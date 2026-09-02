from datetime import timedelta
from unittest.mock import patch

import pytest
from django.contrib.auth import get_user_model
from django.test import override_settings
from django.utils import timezone
from pywebpush import WebPushException
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.sharing.models import TripMembership
from apps.timeline.models import TimelineItem
from apps.trips.models import Trip

from .models import ItemReminder, NotificationSetting, PushSubscription
from .services.reminders import send_due_reminders


User = get_user_model()

VAPID = {
    "VAPID_PUBLIC_KEY": "test-public",
    "VAPID_PRIVATE_KEY": "test-private",
    "VAPID_SUBJECT": "mailto:test@trippy.app",
}


def auth_client(user):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(user).access_token}")
    return client


def make_item(owner, **kwargs):
    trip = Trip.objects.create(owner=owner, title="Test trip")
    return TimelineItem.objects.create(
        trip=trip,
        title="Flight to Barcelona",
        type="flight",
        start_at=timezone.now() + timedelta(days=1),
        **kwargs,
    )


def subscribe(user, endpoint="https://push.example/abc"):
    return PushSubscription.objects.create(
        user=user, endpoint=endpoint, p256dh="key", auth="auth"
    )


@pytest.mark.django_db
def test_reminder_is_one_per_user_per_item():
    owner = User.objects.create_user(username="owner", password="Password123!")
    item = make_item(owner)
    client = auth_client(owner)
    first = timezone.now() + timedelta(hours=5)
    second = timezone.now() + timedelta(hours=6)

    client.put(f"/api/v1/timeline-items/{item.id}/reminder/", {"send_at": first.isoformat()}, format="json")
    response = client.put(
        f"/api/v1/timeline-items/{item.id}/reminder/", {"send_at": second.isoformat()}, format="json"
    )

    assert response.status_code == 200
    assert ItemReminder.objects.filter(user=owner, item=item).count() == 1
    assert ItemReminder.objects.get(user=owner, item=item).send_at.hour == second.hour


@pytest.mark.django_db
def test_each_person_on_a_shared_trip_has_their_own():
    """The rule the design rests on: nobody schedules a push on someone else's phone."""
    owner = User.objects.create_user(username="trip-owner", password="Password123!")
    reader = User.objects.create_user(username="trip-reader", password="Password123!")
    item = make_item(owner)
    TripMembership.objects.create(
        trip=item.trip, user=reader, role=TripMembership.Role.READER, invited_by=owner
    )

    owner_at = timezone.now() + timedelta(hours=3)
    reader_at = timezone.now() + timedelta(hours=4)
    auth_client(owner).put(
        f"/api/v1/timeline-items/{item.id}/reminder/", {"send_at": owner_at.isoformat()}, format="json"
    )
    # A reader cannot edit the trip, but may remind themselves about it.
    response = auth_client(reader).put(
        f"/api/v1/timeline-items/{item.id}/reminder/", {"send_at": reader_at.isoformat()}, format="json"
    )

    assert response.status_code == 201
    assert ItemReminder.objects.filter(item=item).count() == 2
    # And neither sees the other's.
    assert auth_client(reader).get(
        f"/api/v1/timeline-items/{item.id}/reminder/"
    ).json()["reminder"]["send_at"].startswith(reader_at.isoformat()[:13])


@pytest.mark.django_db
def test_an_outsider_cannot_set_a_reminder():
    owner = User.objects.create_user(username="private-owner", password="Password123!")
    outsider = User.objects.create_user(username="outsider", password="Password123!")
    item = make_item(owner)

    response = auth_client(outsider).put(
        f"/api/v1/timeline-items/{item.id}/reminder/",
        {"send_at": (timezone.now() + timedelta(hours=2)).isoformat()},
        format="json",
    )

    assert response.status_code == 404
    assert not ItemReminder.objects.filter(user=outsider).exists()


@pytest.mark.django_db
def test_reminder_must_be_in_the_future():
    owner = User.objects.create_user(username="past-owner", password="Password123!")
    item = make_item(owner)

    response = auth_client(owner).put(
        f"/api/v1/timeline-items/{item.id}/reminder/",
        {"send_at": (timezone.now() - timedelta(minutes=1)).isoformat()},
        format="json",
    )

    assert response.status_code == 400


@pytest.mark.django_db
def test_subscribing_twice_from_one_browser_updates_rather_than_duplicates():
    user = User.objects.create_user(username="resubscriber", password="Password123!")
    client = auth_client(user)
    payload = {
        "endpoint": "https://push.example/same",
        "p256dh": "first",
        "auth": "first-auth",
        "user_agent": "Chrome",
    }

    created = client.post("/api/v1/notifications/subscriptions/", payload, format="json")
    again = client.post(
        "/api/v1/notifications/subscriptions/", {**payload, "p256dh": "second"}, format="json"
    )

    assert created.status_code == 201
    assert again.status_code == 200
    assert PushSubscription.objects.filter(user=user).count() == 1
    assert PushSubscription.objects.get(user=user).p256dh == "second"


@pytest.mark.django_db
@override_settings(**VAPID)
def test_a_due_reminder_is_delivered_and_marked_sent():
    user = User.objects.create_user(username="receiver", password="Password123!")
    item = make_item(user)
    subscribe(user)
    reminder = ItemReminder.objects.create(
        user=user, item=item, send_at=timezone.now() - timedelta(seconds=5)
    )

    with patch("apps.notifications.services.push.webpush") as sender:
        assert send_due_reminders() is True

    assert sender.call_count == 1
    reminder.refresh_from_db()
    assert reminder.status == ItemReminder.Status.SENT
    assert reminder.sent_at is not None


@pytest.mark.django_db
@override_settings(**VAPID)
def test_the_master_switch_suppresses_delivery_without_deleting_anything():
    user = User.objects.create_user(username="silenced", password="Password123!")
    item = make_item(user)
    subscribe(user)
    NotificationSetting.objects.create(user=user, reminders_enabled=False)
    reminder = ItemReminder.objects.create(
        user=user, item=item, send_at=timezone.now() - timedelta(seconds=5)
    )

    with patch("apps.notifications.services.push.webpush") as sender:
        assert send_due_reminders() is True

    assert sender.call_count == 0
    reminder.refresh_from_db()
    assert reminder.status == ItemReminder.Status.FAILED
    # Silenced, not cancelled: the row and the device both survive.
    assert ItemReminder.objects.filter(id=reminder.id).exists()
    assert PushSubscription.objects.filter(user=user).exists()


@pytest.mark.django_db
@override_settings(**VAPID)
def test_a_gone_subscription_is_deleted_rather_than_retried():
    user = User.objects.create_user(username="stale-device", password="Password123!")
    item = make_item(user)
    subscribe(user)
    ItemReminder.objects.create(user=user, item=item, send_at=timezone.now() - timedelta(seconds=5))

    class Gone:
        status_code = 410

    failure = WebPushException("gone")
    failure.response = Gone()

    with patch("apps.notifications.services.push.webpush", side_effect=failure):
        assert send_due_reminders() is True

    assert not PushSubscription.objects.filter(user=user).exists()


@pytest.mark.django_db
@override_settings(**VAPID)
def test_a_transient_failure_keeps_the_subscription():
    """A 500 from the push service is the service having a moment, not a dead device."""
    user = User.objects.create_user(username="flaky-push", password="Password123!")
    item = make_item(user)
    subscribe(user)
    ItemReminder.objects.create(user=user, item=item, send_at=timezone.now() - timedelta(seconds=5))

    class ServerError:
        status_code = 503

    failure = WebPushException("unavailable")
    failure.response = ServerError()

    with patch("apps.notifications.services.push.webpush", side_effect=failure):
        assert send_due_reminders() is True

    assert PushSubscription.objects.filter(user=user).exists()
    assert PushSubscription.objects.get(user=user).last_failed_at is not None


@pytest.mark.django_db
@override_settings(REMINDER_MAX_LATENESS_SECONDS=3600, **VAPID)
def test_a_reminder_missed_by_hours_is_not_delivered_late():
    user = User.objects.create_user(username="overslept", password="Password123!")
    item = make_item(user)
    subscribe(user)
    reminder = ItemReminder.objects.create(
        user=user, item=item, send_at=timezone.now() - timedelta(hours=9)
    )

    with patch("apps.notifications.services.push.webpush") as sender:
        assert send_due_reminders() is True

    assert sender.call_count == 0
    reminder.refresh_from_db()
    assert reminder.status == ItemReminder.Status.FAILED


@pytest.mark.django_db
@override_settings(**VAPID)
def test_nothing_due_is_not_work():
    user = User.objects.create_user(username="quiet", password="Password123!")
    item = make_item(user)
    ItemReminder.objects.create(user=user, item=item, send_at=timezone.now() + timedelta(hours=2))

    assert send_due_reminders() is False


@pytest.mark.django_db
@override_settings(**VAPID)
def test_moving_a_sent_reminder_queues_it_again():
    user = User.objects.create_user(username="mover", password="Password123!")
    item = make_item(user)
    reminder = ItemReminder.objects.create(
        user=user,
        item=item,
        send_at=timezone.now() - timedelta(hours=1),
        status=ItemReminder.Status.SENT,
        sent_at=timezone.now() - timedelta(hours=1),
    )

    auth_client(user).put(
        f"/api/v1/timeline-items/{item.id}/reminder/",
        {"send_at": (timezone.now() + timedelta(hours=3)).isoformat()},
        format="json",
    )

    reminder.refresh_from_db()
    assert reminder.status == ItemReminder.Status.PENDING
    assert reminder.sent_at is None


@pytest.mark.django_db
def test_the_private_vapid_key_is_never_served():
    user = User.objects.create_user(username="curious", password="Password123!")

    with override_settings(**VAPID):
        body = auth_client(user).get("/api/v1/notifications/vapid-key/").json()

    assert body["public_key"] == "test-public"
    assert body["configured"] is True
    assert "test-private" not in str(body)
