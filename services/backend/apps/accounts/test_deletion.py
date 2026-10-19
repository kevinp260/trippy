"""Account deletion: transfer, destruction, the window, and the file sweep."""

from datetime import timedelta

import pytest
from allauth.account.models import EmailAddress
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.attachments.models import MediaAsset, TimelineItemAttachment
from apps.sharing.models import TripMembership
from apps.timeline.models import TimelineItem
from apps.trips.models import Place, Trip, TripPlace

from .deletion import delete_account, deletion_impact
from .jobs import process_next_account_job
from .models import AccountDeletionRequest, PendingStorageObject
from .transfer import successor_for, transfer_trip


User = get_user_model()

MEMORY_STORAGE = {
    "default": {"BACKEND": "django.core.files.storage.InMemoryStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}


def auth_client(user):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(user).access_token}")
    return client


def make_user(name):
    """A user who can reach the endpoints that require a verified address.

    `/auth/me/` uses the default permissions, which include the verification
    check; most other views replace `permission_classes` and skip it.
    """
    user = User.objects.create_user(
        username=name, password="Password123!", email=f"{name}@example.com"
    )
    EmailAddress.objects.create(user=user, email=user.email, primary=True, verified=True)
    return user


def share(trip, user, role=TripMembership.Role.EDITOR):
    return TripMembership.objects.create(trip=trip, user=user, role=role, invited_by=trip.owner)


def add_media(trip, owner, name="photo.webp"):
    return MediaAsset.objects.create(
        owner=owner,
        trip=trip,
        file=SimpleUploadedFile(name, b"bytes", content_type="image/webp"),
        original_filename=name,
        content_type="image/webp",
        media_type=MediaAsset.MediaType.PHOTO,
        size_bytes=5,
    )


def drain():
    """Run the worker until every queue is empty."""
    while process_next_account_job():
        pass


@pytest.mark.django_db
@override_settings(STORAGES=MEMORY_STORAGE)
def test_a_transferred_trip_keeps_the_media_its_old_owner_uploaded():
    """The regression this whole feature exists to prevent.

    MediaAsset.owner cascades from the user. Hand the trip over without moving
    it and the departing account still takes every photo with it, after the
    transfer looked like it worked.
    """
    owner, editor = make_user("leaver"), make_user("stayer")
    trip = Trip.objects.create(owner=owner, title="Shared")
    share(trip, editor)
    media = add_media(trip, owner)
    stored_name = media.file.name

    delete_account(owner)

    trip.refresh_from_db()
    assert trip.owner == editor
    assert MediaAsset.objects.filter(id=media.id).exists()
    assert MediaAsset.objects.get(id=media.id).owner == editor
    assert media.file.storage.exists(stored_name)


@pytest.mark.django_db
def test_a_transferred_trip_stays_editable():
    """Places are keyed to the trip's owner, and validation enforces it.

    Move the trip without moving them and it still reads correctly while
    rejecting every edit that touches a location.
    """
    owner, editor = make_user("owner-e"), make_user("editor-e")
    trip = Trip.objects.create(owner=owner, title="Places")
    share(trip, editor)
    place = Place.objects.create(owner=owner, name="Hotel", provider_types=[])
    TripPlace.objects.create(trip=trip, place=place, category="hotel")
    item = TimelineItem.objects.create(trip=trip, type="hotel", title="Stay", place=place)

    delete_account(owner)

    trip.refresh_from_db()
    for referenced in (Place.objects.filter(timeline_items__trip=trip).distinct()):
        assert referenced.owner_id == trip.owner_id

    response = auth_client(editor).patch(
        f"/api/v1/timeline-items/{item.id}/",
        {"title_override": "Renamed"},
        format="json",
    )
    assert response.status_code == 200, response.data


@pytest.mark.django_db
def test_a_place_the_leaver_still_needs_is_copied_not_taken():
    owner, editor = make_user("owner-c"), make_user("editor-c")
    shared = Trip.objects.create(owner=owner, title="Shared")
    kept = Trip.objects.create(owner=owner, title="Kept")
    second_editor = make_user("editor-kept")
    share(shared, editor)
    share(kept, second_editor)

    place = Place.objects.create(owner=owner, name="Airport", provider_types=[])
    TripPlace.objects.create(trip=shared, place=place, category="airport")
    TripPlace.objects.create(trip=kept, place=place, category="airport")

    transfer_trip(shared, editor)

    # The original stays where the other trip can still reach it.
    assert Place.objects.get(id=place.id).owner == owner
    copied = TripPlace.objects.get(trip=shared).place
    assert copied.id != place.id
    assert copied.owner == editor


@pytest.mark.django_db
def test_a_place_the_recipient_already_owns_is_merged():
    """Reassigning would violate unique_owner_provider_place."""
    owner, editor = make_user("owner-m"), make_user("editor-m")
    trip = Trip.objects.create(owner=owner, title="Merge")
    share(trip, editor)

    theirs = Place.objects.create(
        owner=owner, name="El Prat", provider="google", provider_place_id="abc",
    )
    already = Place.objects.create(
        owner=editor, name="El Prat", provider="google", provider_place_id="abc",
    )
    TripPlace.objects.create(trip=trip, place=theirs, category="airport")
    item = TimelineItem.objects.create(trip=trip, type="flight", title="Fly", place=theirs)

    transfer_trip(trip, editor)

    item.refresh_from_db()
    assert item.place_id == already.id
    assert Place.objects.filter(owner=editor, provider_place_id="abc").count() == 1


@pytest.mark.django_db
def test_readers_neither_inherit_nor_save_a_trip():
    owner = make_user("owner-r")
    trip = Trip.objects.create(owner=owner, title="Read only")
    for index in range(3):
        share(trip, make_user(f"reader{index}"), role=TripMembership.Role.READER)

    assert successor_for(trip) is None
    assert deletion_impact(owner)["trips_deleted"][0]["title"] == "Read only"

    delete_account(owner)
    assert not Trip.objects.filter(id=trip.id).exists()


@pytest.mark.django_db
def test_the_oldest_editor_inherits():
    owner = make_user("owner-o")
    trip = Trip.objects.create(owner=owner, title="Queue")
    first, second = make_user("first"), make_user("second")
    share(trip, first)
    share(trip, second)
    # A reader joining earlier must not jump the queue.
    TripMembership.objects.filter(trip=trip, user=second).update(
        created_at=timezone.now() - timedelta(days=10)
    )

    assert successor_for(trip) == second


@pytest.mark.django_db
def test_a_collaborator_leaving_does_not_touch_the_owners_trip():
    owner, editor = make_user("owner-k"), make_user("editor-k")
    trip = Trip.objects.create(owner=owner, title="Theirs")
    share(trip, editor)

    delete_account(editor)

    trip.refresh_from_db()
    assert trip.owner == owner
    assert not TripMembership.objects.filter(trip=trip).exists()


@pytest.mark.django_db
@override_settings(STORAGES=MEMORY_STORAGE)
def test_files_are_queued_and_then_actually_removed(django_capture_on_commit_callbacks):
    """Attachments and cover images used to be orphaned in storage entirely."""
    owner = make_user("filer")
    trip = Trip.objects.create(owner=owner, title="Files")
    media = add_media(trip, owner)
    item = TimelineItem.objects.create(trip=trip, type="custom", title="Item")
    attachment = TimelineItemAttachment.objects.create(
        timeline_item=item,
        file=SimpleUploadedFile("ticket.pdf", b"pdf", content_type="application/pdf"),
        original_filename="ticket.pdf",
        content_type="application/pdf",
        size_bytes=3,
    )
    storage = media.file.storage
    keys = [media.file.name, attachment.file.name]

    with django_capture_on_commit_callbacks(execute=True):
        delete_account(owner)

    assert PendingStorageObject.objects.count() == len(keys)
    drain()
    assert PendingStorageObject.objects.count() == 0
    for key in keys:
        assert not storage.exists(key)


@pytest.mark.django_db
@override_settings(STORAGES=MEMORY_STORAGE)
def test_the_sweep_is_safe_to_run_twice(django_capture_on_commit_callbacks):
    owner = make_user("twice")
    trip = Trip.objects.create(owner=owner, title="Idempotent")
    add_media(trip, owner)
    with django_capture_on_commit_callbacks(execute=True):
        trip.delete()

    row = PendingStorageObject.objects.get()
    from django.core.files.storage import default_storage

    default_storage.delete(row.storage_key)

    # The object is already gone; the sweep must still finish cleanly.
    drain()
    assert PendingStorageObject.objects.count() == 0


@pytest.mark.django_db
def test_asking_to_be_deleted_schedules_it_rather_than_doing_it():
    user = make_user("waiting")
    trip = Trip.objects.create(owner=user, title="Still here")

    response = auth_client(user).post(
        "/api/v1/auth/account/deletion/",
        {"current_password": "Password123!"},
        format="json",
    )

    assert response.status_code == 202, response.data
    assert Trip.objects.filter(id=trip.id).exists()
    assert User.objects.filter(id=user.id).exists()
    assert AccountDeletionRequest.objects.get(user=user).status == "pending"


@pytest.mark.django_db
def test_the_wrong_password_does_not_schedule_anything():
    user = make_user("careful")
    response = auth_client(user).post(
        "/api/v1/auth/account/deletion/",
        {"current_password": "not-it"},
        format="json",
    )
    assert response.status_code == 400
    assert not AccountDeletionRequest.objects.filter(user=user).exists()


@pytest.mark.django_db
def test_a_scheduled_account_is_locked_out_of_everything_but_leaving():
    user = make_user("locked")
    Trip.objects.create(owner=user, title="Frozen")
    from rest_framework_simplejwt.tokens import AccessToken

    other_token = AccessToken.for_user(user)
    other_token.set_iat(at_time=timezone.now() - timedelta(minutes=1))
    other_device = APIClient()
    other_device.credentials(HTTP_AUTHORIZATION=f"Bearer {other_token}")
    client = auth_client(user)
    asked = client.post(
        "/api/v1/auth/account/deletion/", {"current_password": "Password123!"}, format="json"
    )
    # Like the frontend: carry on with the fresh pair the request hands back.
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {asked.data['access']}")

    # Every other device is signed out at once.
    assert other_device.get("/api/v1/auth/me/").status_code == 401
    assert client.get("/api/v1/trips/").status_code == 403
    # But it can still see itself, and change its mind.
    assert client.get("/api/v1/auth/me/").status_code == 200
    assert client.get("/api/v1/auth/account/deletion/").status_code == 200

    assert client.delete("/api/v1/auth/account/deletion/").status_code == 200
    assert client.get("/api/v1/trips/").status_code == 200


@pytest.mark.django_db
def test_the_worker_waits_for_the_window():
    user = make_user("patient")
    request = AccountDeletionRequest.objects.create(user=user)

    assert process_next_account_job() is False
    assert User.objects.filter(id=user.id).exists()

    request.scheduled_for = timezone.now() - timedelta(seconds=1)
    request.save(update_fields=("scheduled_for",))

    assert process_next_account_job() is True
    assert not User.objects.filter(id=user.id).exists()


@pytest.mark.django_db
def test_deleting_an_account_revokes_its_sessions_and_devices():
    from kvn_notify import notify
    from kvn_notify.models import Notification
    from kvn_notify.models import PushSubscription as Device
    from apps.notifications.models import ItemReminder, PushSubscription
    from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken

    user = make_user("gone")
    trip = Trip.objects.create(owner=user, title="Last")
    item = TimelineItem.objects.create(trip=trip, type="custom", title="Item")
    PushSubscription.objects.create(user=user, endpoint="https://push.example/x", p256dh="k", auth="a")
    Device.objects.create(user=user, endpoint="https://push.example/y", p256dh="k", auth="a")
    notify(user, "trip.item_reminder", {"title": "T", "body": "B", "url": "/", "tag": "t"})
    ItemReminder.objects.create(user=user, item=item, send_at=timezone.now() + timedelta(days=1))
    RefreshToken.for_user(user)

    delete_account(user)

    assert not PushSubscription.objects.filter(endpoint="https://push.example/x").exists()
    assert not Device.objects.filter(endpoint="https://push.example/y").exists()
    assert not Notification.objects.exists()
    assert not ItemReminder.objects.exists()
    assert BlacklistedToken.objects.exists()


@pytest.mark.django_db
@override_settings(STORAGES=MEMORY_STORAGE)
def test_an_export_carries_the_trips_and_their_files():
    import json
    import zipfile

    from .models import AccountExport

    user = make_user("packer")
    trip = Trip.objects.create(owner=user, title="Portugal")
    add_media(trip, user, name="beach.webp")

    export = AccountExport.objects.create(user=user)
    assert process_next_account_job() is True

    export.refresh_from_db()
    assert export.status == AccountExport.Status.READY
    with zipfile.ZipFile(export.file.open("rb")) as archive:
        names = archive.namelist()
        document = json.loads(archive.read("account.json"))

    assert any(name.startswith("media/") for name in names)
    assert document["account"]["username"] == "packer"
    assert document["trips"][0]["title"] == "Portugal"


@pytest.mark.django_db
def test_an_export_carries_reminders_devices_and_notifications_without_push_keys():
    from kvn_notify import notify
    from kvn_notify.models import PushSubscription as Device

    from apps.accounts.export import build_document
    from apps.notifications.models import ItemReminder

    user = make_user("notified")
    item = TimelineItem.objects.create(
        trip=Trip.objects.create(owner=user, title="Japan"), type="flight", title="NRT"
    )
    ItemReminder.objects.create(user=user, item=item, send_at=timezone.now() + timedelta(hours=1))
    Device.objects.create(user=user, endpoint="https://push.example/secret", p256dh="key-1", auth="auth-1")
    notify(user, "trip.item_reminder", {"title": "NRT", "body": "Soon", "url": "/today", "tag": "t"})

    document = build_document(user)

    assert document["reminders"][0]["item_id"] == item.id
    assert document["notifications"]["notifications"][0]["title"] == "NRT"
    assert len(document["notifications"]["devices"]) == 1
    flat = str(document)
    assert "push.example/secret" not in flat and "key-1" not in flat and "auth-1" not in flat


@pytest.mark.django_db
def test_a_google_only_account_confirms_with_google(monkeypatch):
    """The branch that decides whether Google users can delete themselves at all.

    They have no usable password, so the password gate would refuse them
    forever. They re-authenticate the way they signed in.
    """
    user = make_user("google-only")
    user.set_unusable_password()
    user.save(update_fields=("password",))

    monkeypatch.setattr(
        "apps.accounts.serializers.resolve_google_identity",
        lambda request, credential: {"email": user.email},
    )

    response = auth_client(user).post(
        "/api/v1/auth/account/deletion/",
        {"credential": "a-google-id-token"},
        format="json",
    )

    assert response.status_code == 202, response.data
    assert AccountDeletionRequest.objects.filter(user=user).exists()


@pytest.mark.django_db
def test_a_google_credential_for_a_different_account_is_refused(monkeypatch):
    user = make_user("google-wrong")
    user.set_unusable_password()
    user.save(update_fields=("password",))

    monkeypatch.setattr(
        "apps.accounts.serializers.resolve_google_identity",
        lambda request, credential: {"email": "someone.else@example.com"},
    )

    response = auth_client(user).post(
        "/api/v1/auth/account/deletion/",
        {"credential": "someone-elses-token"},
        format="json",
    )

    assert response.status_code == 400
    assert not AccountDeletionRequest.objects.filter(user=user).exists()


@pytest.mark.django_db
def test_a_google_only_account_cannot_be_deleted_with_no_proof():
    user = make_user("google-bare")
    user.set_unusable_password()
    user.save(update_fields=("password",))

    response = auth_client(user).post("/api/v1/auth/account/deletion/", {}, format="json")

    assert response.status_code == 400
    assert not AccountDeletionRequest.objects.filter(user=user).exists()


@pytest.mark.django_db
@override_settings(STORAGES=MEMORY_STORAGE)
def test_the_archive_carries_tickets_and_documents_too():
    """Attachments are the most sensitive files here, and the ones an export
    would be most obviously wrong to leave out."""
    import zipfile

    from .models import AccountExport

    user = make_user("documents")
    trip = Trip.objects.create(owner=user, title="Paperwork")
    item = TimelineItem.objects.create(trip=trip, type="flight", title="Flight")
    TimelineItemAttachment.objects.create(
        timeline_item=item,
        file=SimpleUploadedFile("boarding.pdf", b"%PDF-1.4", content_type="application/pdf"),
        original_filename="boarding.pdf",
        content_type="application/pdf",
        size_bytes=8,
    )

    export = AccountExport.objects.create(user=user)
    assert process_next_account_job() is True

    export.refresh_from_db()
    with zipfile.ZipFile(export.file.open("rb")) as archive:
        names = archive.namelist()

    assert any(name.startswith("documents/") and name.endswith("boarding.pdf") for name in names)


@pytest.mark.django_db
@override_settings(STORAGES=MEMORY_STORAGE)
def test_an_expired_archive_is_swept_and_its_file_removed(django_capture_on_commit_callbacks):
    from .models import AccountExport

    user = make_user("expired")
    Trip.objects.create(owner=user, title="Old")
    export = AccountExport.objects.create(user=user)
    assert process_next_account_job() is True

    export.refresh_from_db()
    storage, stored_name = export.file.storage, export.file.name
    export.expires_at = timezone.now() - timedelta(seconds=1)
    export.save(update_fields=("expires_at",))

    with django_capture_on_commit_callbacks(execute=True):
        assert process_next_account_job() is True

    assert not AccountExport.objects.filter(id=export.id).exists()
    drain()
    assert not storage.exists(stored_name)
