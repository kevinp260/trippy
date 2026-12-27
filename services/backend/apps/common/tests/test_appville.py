"""What Trippy counts for the owner's Appville town (docs/decisions/0043)."""

import smtplib
from datetime import timedelta
from unittest import mock

import pytest
from appville.models import Seen
from appville.recorder import recorder
from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.jobs import process_next_account_job
from apps.attachments.tests import auth_client, image_upload
from apps.sharing.models import TripMembership, TripShareLink
from apps.trips.models import Trip


User = get_user_model()

STAY = {
    "type": "hotel",
    "title": "Hotel Sol",
    "starts_at": "2027-05-01T15:00:00Z",
    "ends_at": "2027-05-04T10:00:00Z",
}


@pytest.fixture
def owner(db):
    return User.objects.create_user(username="owner", password="Password123!")


@pytest.fixture
def trip(owner):
    return Trip.objects.create(owner=owner, title="Madrid")


@pytest.fixture
def switched_on(owner, trip):
    """Appville on, with nothing sent and no thread near the test database."""
    on = {**settings.APPVILLE, "URL": "http://hub.invalid", "KEY": "avk_test"}
    with (
        override_settings(APPVILLE=on),
        mock.patch.object(recorder, "start"),
        mock.patch.object(recorder, "request"),
        mock.patch.object(recorder, "active"),
        mock.patch.object(recorder, "event"),
    ):
        yield recorder


@pytest.fixture
def counted(switched_on, django_capture_on_commit_callbacks):
    """The events that something counts, once its transaction is committed."""

    def run(action):
        switched_on.event.reset_mock()
        with django_capture_on_commit_callbacks(execute=True):
            response = action()
        return response, [call.args for call in switched_on.event.call_args_list]

    return run


def register(username):
    return APIClient().post(
        "/api/v1/auth/register/",
        {
            "username": username,
            "email": f"{username}@example.com",
            "password": "StrongPass123",
            "accept_terms": True,
        },
        format="json",
    )


def test_tests_never_send_anything():
    assert settings.APPVILLE["URL"] == ""


def test_a_sign_up_counts(counted):
    response, events = counted(lambda: register("newcomer"))

    assert response.status_code == 201, response.data
    assert events == [("signup", 1)]


@override_settings(
    REQUIRE_VERIFIED_EMAIL=True,
    EMAIL_BACKEND="django.core.mail.backends.smtp.EmailBackend",
)
def test_a_sign_up_that_is_rolled_back_does_not(counted, monkeypatch):
    def refuse(*args, **kwargs):
        raise smtplib.SMTPSenderRefused(553, b"Sender address rejected", "x@y.z")

    monkeypatch.setattr(
        "django.core.mail.backends.smtp.EmailBackend.send_messages", refuse
    )
    response, events = counted(lambda: register("stranded"))

    assert response.status_code == 503
    assert events == []


def test_a_new_trip_counts(counted, owner):
    response, events = counted(
        lambda: auth_client(owner).post(
            "/api/v1/trips/", {"title": "Lisbon"}, format="json"
        )
    )

    assert response.status_code == 201, response.data
    assert events == [("trip_created", 1)]


def test_a_plan_counts_once_and_editing_it_does_not(counted, owner, trip):
    client = auth_client(owner)
    created, events = counted(
        lambda: client.post(f"/api/v1/trips/{trip.id}/plans/", STAY, format="json")
    )

    assert created.status_code == 201, created.data
    # A stay is more than one moment on the timeline, and still one plan.
    assert trip.timeline_items.count() > 1
    assert events == [("plan_added", 1)]

    edited, events = counted(
        lambda: client.patch(
            f"/api/v1/timeline-plans/{created.data['id']}/",
            {"title": "Hotel Luna"},
            format="json",
        )
    )
    assert edited.status_code == 200, edited.data
    assert events == []


def test_a_photo_counts(counted, owner, trip, tmp_path):
    with override_settings(MEDIA_ROOT=tmp_path):
        response, events = counted(
            lambda: auth_client(owner).post(
                f"/api/v1/trips/{trip.id}/media/", {"file": image_upload()}
            )
        )

    assert response.status_code == 201, response.data
    assert events == [("memory_added", 1)]


def test_joining_counts_and_opening_the_invite_again_does_not(counted, owner, trip):
    friend = User.objects.create_user(username="friend", password="Password123!")
    link = TripShareLink.objects.create(
        trip=trip,
        created_by=owner,
        role=TripMembership.Role.READER,
        expires_at=timezone.now() + timedelta(hours=1),
    )

    def join():
        return auth_client(friend).post(f"/api/v1/share/{link.token}/join/")

    response, events = counted(join)
    assert response.status_code == 200, response.data
    assert events == [("trip_joined", 1)]

    response, events = counted(join)
    assert response.status_code == 200, response.data
    assert events == []


def test_a_token_request_counts_by_its_pattern_and_its_user(switched_on, owner, trip):
    auth_client(owner).get(f"/api/v1/trips/{trip.id}/")

    method, route, failed, _ = switched_on.request.call_args.args
    assert (method, failed) == ("GET", False)
    assert "trips/" in route
    assert str(trip.id) not in route
    switched_on.active.assert_called_once_with(owner.pk)


@pytest.mark.django_db
def test_the_account_worker_forgets_who_was_active_while_switched_off():
    now = timezone.now()
    Seen.objects.create(who="old", at=now - timedelta(minutes=61))
    Seen.objects.create(who="recent", at=now - timedelta(minutes=30))

    assert process_next_account_job() is True
    assert list(Seen.objects.values_list("who", flat=True)) == ["recent"]
    assert process_next_account_job() is False
