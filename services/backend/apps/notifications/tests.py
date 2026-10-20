import json
from datetime import timedelta
from unittest.mock import patch

import pytest
from django.apps import apps as django_apps
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import override_settings
from django.utils import timezone
from kvn_notify.models import Delivery, Notification, Preference
from kvn_notify.models import PushSubscription as Device
from pywebpush import WebPushException
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.sharing.models import TripMembership
from apps.timeline.models import TimelineItem
from apps.trips.models import Trip

from .models import ItemReminder
from .notification_types import ITEM_REMINDER
from .services.reminders import send_due_reminders


User = get_user_model()

KVN = {
    **settings.KVN_NOTIFY,
    "VAPID_PUBLIC_KEY": "test-public",
    "VAPID_PRIVATE_KEY": "test-private",
    "VAPID_SUBJECT": "mailto:test@trippy.app",
    # Test endpoints are not real hosts; skip the DNS safety lookup.
    "VALIDATE_PUSH_ENDPOINTS": False,
}


def auth_client(user):
    """Like the Next.js proxy: the access token in an Authorization header."""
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
    return Device.objects.create(user=user, endpoint=endpoint, p256dh="key", auth="auth")


def due_reminder(user, item, **kwargs):
    return ItemReminder.objects.create(
        user=user, item=item, send_at=timezone.now() - timedelta(seconds=5), **kwargs
    )


def push_failure(status):
    class Response:
        status_code = status
        text = ""
        headers = {}

    failure = WebPushException("push service said no")
    failure.response = Response()
    return failure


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
@override_settings(KVN_NOTIFY=KVN)
def test_a_browser_subscribes_through_kvn_notify_with_the_proxy_token():
    """The proxy's Authorization header is the login; no CSRF token is needed."""
    user = User.objects.create_user(username="resubscriber", password="Password123!")
    client = auth_client(user)
    payload = {"endpoint": "https://push.example/same", "keys": {"p256dh": "first", "auth": "first-auth"}}

    created = client.post("/api/v1/notify/subscriptions/", payload, format="json", HTTP_USER_AGENT="Mozilla/5.0 (Android 14) Chrome/130.0")
    again = client.post(
        "/api/v1/notify/subscriptions/",
        {**payload, "keys": {"p256dh": "second", "auth": "first-auth"}},
        format="json",
    )

    assert created.status_code == 201
    assert again.status_code == 200
    assert Device.objects.filter(user=user).count() == 1
    assert Device.objects.get(user=user).p256dh == "second"

    removed = client.delete("/api/v1/notify/subscriptions/", {"endpoint": payload["endpoint"]}, format="json")
    assert removed.status_code == 204
    assert not Device.objects.filter(user=user).exists()


@pytest.mark.django_db
def test_kvn_notify_endpoints_need_a_login():
    response = APIClient().post(
        "/api/v1/notify/subscriptions/",
        {"endpoint": "https://push.example/x", "keys": {"p256dh": "k", "auth": "a"}},
        format="json",
    )
    assert response.status_code == 401


@pytest.mark.django_db
def test_an_account_scheduled_for_deletion_cannot_add_devices():
    """Trippy's account-state checks run on kvn-notify's endpoints too."""
    from apps.accounts.exceptions import AccountScheduledForDeletion

    user = User.objects.create_user(username="leaving", password="Password123!")
    with patch(
        "apps.accounts.deletion.pending_request_for",
        return_value=type("Pending", (), {"scheduled_for": timezone.now()})(),
    ):
        response = auth_client(user).post(
            "/api/v1/notify/subscriptions/",
            {"endpoint": "https://push.example/x", "keys": {"p256dh": "k", "auth": "a"}},
            format="json",
        )
    assert AccountScheduledForDeletion.status_code == response.status_code == 403
    assert not Device.objects.filter(user=user).exists()


@pytest.mark.django_db
@override_settings(KVN_NOTIFY=KVN)
def test_a_due_reminder_is_handed_over_and_the_worker_sends_it():
    user = User.objects.create_user(username="receiver", password="Password123!")
    item = make_item(user, location_name="Tirana Airport")
    subscribe(user)
    subscribe(user, "https://push.example/laptop")
    reminder = due_reminder(user, item)

    assert send_due_reminders() is True

    reminder.refresh_from_db()
    assert reminder.status == ItemReminder.Status.SENT
    assert reminder.sent_at is not None
    notification = Notification.objects.get(user=user, type=ITEM_REMINDER)
    assert notification.title == "Flight to Barcelona"
    assert notification.body == "Coming up at Tirana Airport."
    assert notification.url == f"/trips/{item.trip_id}/timeline/{item.id}"
    assert notification.deliveries.filter(status=Delivery.Status.PENDING).count() == 2

    with patch("pywebpush.webpush") as sender:
        call_command("notify_worker", "--once", verbosity=0)

    assert sender.call_count == 2
    payload = json.loads(sender.call_args.kwargs["data"])
    assert payload["tag"] == f"reminder-{reminder.id}"
    assert payload["badge"] == "/pwa/badge-96.png"
    assert not Delivery.objects.exclude(status=Delivery.Status.SENT).exists()


@pytest.mark.django_db
@override_settings(KVN_NOTIFY=KVN)
def test_the_master_switch_suppresses_delivery_without_deleting_anything():
    user = User.objects.create_user(username="silenced", password="Password123!")
    item = make_item(user)
    subscribe(user)
    reminder = due_reminder(user, item)

    response = auth_client(user).patch(
        "/api/v1/notifications/settings/", {"reminders_enabled": False}, format="json"
    )
    assert response.status_code == 200
    assert response.json()["reminders_enabled"] is False
    assert Preference.objects.get(user=user, type=ITEM_REMINDER, channel="push").enabled is False

    assert send_due_reminders() is True

    reminder.refresh_from_db()
    assert reminder.status == ItemReminder.Status.FAILED
    assert reminder.error == "Notifications are turned off."
    assert not Notification.objects.exists()
    # Silenced, not cancelled: the row and the device both survive.
    assert ItemReminder.objects.filter(id=reminder.id).exists()
    assert Device.objects.filter(user=user).exists()


@pytest.mark.django_db
@override_settings(KVN_NOTIFY=KVN)
def test_a_reminder_with_no_device_is_marked_failed():
    user = User.objects.create_user(username="deviceless", password="Password123!")
    reminder = due_reminder(user, make_item(user))

    assert send_due_reminders() is True

    reminder.refresh_from_db()
    assert reminder.status == ItemReminder.Status.FAILED
    assert reminder.error == "No device to send it to."


@pytest.mark.django_db
@override_settings(KVN_NOTIFY=KVN)
def test_a_gone_device_is_deleted_rather_than_retried():
    user = User.objects.create_user(username="stale-device", password="Password123!")
    subscribe(user)
    due_reminder(user, make_item(user))
    send_due_reminders()

    with patch("pywebpush.webpush", side_effect=push_failure(410)):
        call_command("notify_worker", "--once", verbosity=0)
    assert Device.objects.get(user=user).active is False

    # The reminder loop forgets it when idle, as Trippy always has.
    call_command("send_due_reminders", "--once")
    assert not Device.objects.filter(user=user).exists()


@pytest.mark.django_db
@override_settings(KVN_NOTIFY=KVN)
def test_a_transient_failure_keeps_the_device_and_retries():
    """A 503 from the push service is the service having a moment, not a dead device."""
    user = User.objects.create_user(username="flaky-push", password="Password123!")
    subscribe(user)
    due_reminder(user, make_item(user))
    send_due_reminders()

    with patch("pywebpush.webpush", side_effect=push_failure(503)):
        call_command("notify_worker", "--once", verbosity=0)

    assert Device.objects.get(user=user).active is True
    delivery = Delivery.objects.get()
    assert delivery.status == Delivery.Status.PENDING
    assert delivery.next_attempt_at > timezone.now()


@pytest.mark.django_db
@override_settings(REMINDER_MAX_LATENESS_SECONDS=3600, KVN_NOTIFY=KVN)
def test_a_reminder_missed_by_hours_is_not_delivered_late():
    user = User.objects.create_user(username="overslept", password="Password123!")
    item = make_item(user)
    subscribe(user)
    reminder = ItemReminder.objects.create(
        user=user, item=item, send_at=timezone.now() - timedelta(hours=9)
    )

    assert send_due_reminders() is True

    reminder.refresh_from_db()
    assert reminder.status == ItemReminder.Status.FAILED
    assert not Notification.objects.exists()


@pytest.mark.django_db
@override_settings(KVN_NOTIFY=KVN)
def test_nothing_due_is_not_work():
    user = User.objects.create_user(username="quiet", password="Password123!")
    item = make_item(user)
    ItemReminder.objects.create(user=user, item=item, send_at=timezone.now() + timedelta(hours=2))

    assert send_due_reminders() is False


@pytest.mark.django_db
@override_settings(KVN_NOTIFY=KVN)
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
@override_settings(KVN_NOTIFY=KVN)
def test_a_moved_reminder_is_sent_again_at_its_new_time():
    user = User.objects.create_user(username="twice", password="Password123!")
    subscribe(user)
    reminder = due_reminder(user, make_item(user))
    send_due_reminders()

    reminder.send_at = timezone.now() - timedelta(seconds=1)
    reminder.status = ItemReminder.Status.PENDING
    reminder.save()
    send_due_reminders()

    assert Notification.objects.filter(user=user).count() == 2


@pytest.mark.django_db
@override_settings(KVN_NOTIFY=KVN)
def test_the_private_vapid_key_is_never_served():
    body = APIClient().get("/api/v1/notify/vapid-key/").json()

    assert body["public_key"] == "test-public"
    assert "test-private" not in str(body)


@pytest.mark.django_db
def test_settings_list_your_devices_and_remove_one():
    user = User.objects.create_user(username="lister", password="Password123!")
    other = User.objects.create_user(username="someone-else", password="Password123!")
    phone = Device.objects.create(
        user=user,
        endpoint="https://push.example/phone",
        p256dh="k",
        auth="a",
        user_agent="Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36",
    )
    theirs = subscribe(other, "https://push.example/theirs")
    client = auth_client(user)

    body = client.get("/api/v1/notifications/settings/").json()
    assert body["reminders_enabled"] is True
    assert body["push_configured"] is False  # no keys in the test settings
    assert [device["name"] for device in body["devices"]] == ["Chrome on Android"]
    assert body["devices"][0]["endpoint"] == phone.endpoint
    assert "p256dh" not in body["devices"][0]

    assert client.delete(f"/api/v1/notifications/devices/{theirs.id}/").status_code == 404
    assert client.delete(f"/api/v1/notifications/devices/{phone.id}/").status_code == 204
    assert not Device.objects.filter(user=user).exists()
    assert Device.objects.filter(user=other).exists()


@pytest.mark.django_db(transaction=True)
def test_the_migrations_move_devices_and_the_switch_into_kvn_notify():
    """0002 copied the old devices and switch into kvn-notify; 0003 dropped the old
    tables. Run against the real migrations, from before the copy to after the drop."""
    from django.db import connection
    from django.db.migrations.executor import MigrationExecutor

    def migrate(target):
        executor = MigrationExecutor(connection)
        executor.loader.build_graph()
        executor.migrate([target])
        return executor.loader.project_state([target]).apps

    old_apps = migrate(("notifications", "0001_initial"))
    OldUser = old_apps.get_model(*settings.AUTH_USER_MODEL.split("."))
    OldDevice = old_apps.get_model("notifications", "PushSubscription")
    OldSetting = old_apps.get_model("notifications", "NotificationSetting")
    try:
        person = OldUser.objects.create(username="existing", password="!")
        old = OldDevice.objects.create(
            user=person,
            endpoint="https://fcm.googleapis.com/fcm/send/abc",
            p256dh="their-key",
            auth="their-auth",
            user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15",
            last_seen_at=timezone.now(),
        )
        OldSetting.objects.create(user=person, reminders_enabled=False)
    finally:
        migrate(("notifications", "0003_remove_legacy_device_tables"))

    device = Device.objects.get(user_id=person.pk)
    assert (device.endpoint, device.p256dh, device.auth) == (old.endpoint, "their-key", "their-auth")
    assert device.active and device.device_name == "Safari on macOS"
    assert device.created_at == old.created_at
    assert Preference.objects.get(user_id=person.pk, type=ITEM_REMINDER, channel="push").enabled is False
    tables = connection.introspection.table_names()
    assert "notifications_pushsubscription" not in tables
    assert "notifications_notificationsetting" not in tables