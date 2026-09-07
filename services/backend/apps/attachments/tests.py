from io import BytesIO
from pathlib import Path

import pytest
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.timeline.models import TimelineItem
from apps.sharing.models import TripMembership
from apps.trips.models import Place, Trip, TripPlace

from apps.accounts.jobs import process_next_account_job

from .models import MediaAsset, TimelineItemAttachment
from .processing import process_next_media


def drain_storage_queue():
    """Stored files are removed by the account worker, not by the delete itself.

    Deleting a row queues its object and returns; a cascade of thousands would
    otherwise make a storage call per row inside one transaction, and lose them
    all if the worker died. Tests that assert the bytes are gone have to let
    the sweeper run.
    """
    while process_next_account_job():
        pass


User = get_user_model()


def auth_client(user):
    client = APIClient()
    token = RefreshToken.for_user(user)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
    return client


def image_upload(name="memory.png"):
    content = BytesIO()
    Image.new("RGB", (24, 16), color=(15, 131, 138)).save(content, format="PNG")
    return SimpleUploadedFile(name, content.getvalue(), content_type="image/png")


def large_image_upload(name="large-memory.png"):
    content = BytesIO()
    image = Image.effect_noise((1600, 1000), 80).convert("RGB")
    image.save(content, format="PNG")
    return SimpleUploadedFile(name, content.getvalue(), content_type="image/png")


@pytest.mark.django_db
def test_attachment_upload_validation_blocks_invalid_files():
    user = User.objects.create_user(username="owner", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Trip")
    item = TimelineItem.objects.create(trip=trip, title="Train", type="train")

    invalid_file = SimpleUploadedFile(
        "script.txt",
        b"echo nope",
        content_type="text/plain",
    )

    response = auth_client(user).post(
        f"/api/v1/timeline-items/{item.id}/attachments/",
        {
            "file": invalid_file,
            "attachment_type": "other",
        },
    )

    assert response.status_code == 400
    assert "file" in response.json()["errors"]
    assert TimelineItemAttachment.objects.count() == 0


@pytest.mark.django_db
def test_attachment_download_enforces_owner_permissions():
    owner = User.objects.create_user(username="owner", password="Password123!")
    outsider = User.objects.create_user(username="outsider", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Trip")
    item = TimelineItem.objects.create(trip=trip, title="Hotel", type="hotel")
    valid_file = SimpleUploadedFile(
        "ticket.pdf",
        b"%PDF-1.4 test pdf",
        content_type="application/pdf",
    )
    attachment = TimelineItemAttachment.objects.create(
        timeline_item=item,
        file=valid_file,
        original_filename="ticket.pdf",
        content_type="application/pdf",
        size_bytes=valid_file.size,
        attachment_type="ticket",
    )

    owner_response = auth_client(owner).get(
        f"/api/v1/attachments/{attachment.id}/download/"
    )
    outsider_response = auth_client(outsider).get(
        f"/api/v1/attachments/{attachment.id}/download/"
    )

    assert owner_response.status_code == 200
    assert outsider_response.status_code == 404


@pytest.mark.django_db
def test_trip_media_upload_list_download_and_delete_are_private(tmp_path, django_capture_on_commit_callbacks):
    owner = User.objects.create_user(username="media-owner", password="Password123!")
    reader = User.objects.create_user(username="media-reader", password="Password123!")
    outsider = User.objects.create_user(username="media-outsider", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Media trip")
    place = Place.objects.create(owner=owner, name="Saved square")
    TripPlace.objects.create(trip=trip, place=place, category="venue")
    TripMembership.objects.create(
        trip=trip,
        user=reader,
        role=TripMembership.Role.READER,
        invited_by=owner,
    )

    with override_settings(MEDIA_ROOT=tmp_path):
        upload_response = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/",
            {
                "file": image_upload(),
                "title": "Morning square",
                "place": str(place.id),
            },
        )

        assert upload_response.status_code == 201
        media_id = upload_response.json()["id"]
        # Dimensions are recorded at upload now; the worker used to fill them.
        assert upload_response.json()["width"] == 24
        assert upload_response.json()["height"] == 16
        assert upload_response.json()["original_filename"] == "memory.png"
        assert upload_response.json()["processing_status"] == "ready"
        assert process_next_media() is False

        owner_list = auth_client(owner).get(f"/api/v1/trips/{trip.id}/media/")
        reader_list = auth_client(reader).get(f"/api/v1/trips/{trip.id}/media/")
        reader_upload = auth_client(reader).post(
            f"/api/v1/trips/{trip.id}/media/", {"file": image_upload("reader.png")}
        )
        outsider_download = auth_client(outsider).get(
            f"/api/v1/media/{media_id}/download/"
        )
        owner_download = auth_client(owner).get(
            f"/api/v1/media/{media_id}/download/"
        )
        reader_download = auth_client(reader).get(
            f"/api/v1/media/{media_id}/download/"
        )

        assert owner_list.status_code == 200
        assert owner_list.json()["results"][0]["id"] == media_id
        assert reader_list.status_code == 200
        assert reader_upload.status_code == 403
        assert outsider_download.status_code == 404
        assert owner_download.status_code == 200
        assert reader_download.status_code == 200
        assert owner_download["Cache-Control"] == "private, no-store"

        stored_path = MediaAsset.objects.get(id=media_id).file.path
        with django_capture_on_commit_callbacks(execute=True):
            delete_response = auth_client(owner).delete(f"/api/v1/media/{media_id}/")

        assert delete_response.status_code == 204
        assert not MediaAsset.objects.filter(id=media_id).exists()
        drain_storage_queue()
        assert not Path(stored_path).exists()


@pytest.mark.django_db
def test_media_rejects_invalid_signature_and_unrelated_place(tmp_path):
    owner = User.objects.create_user(username="media-validation", password="Password123!")
    other = User.objects.create_user(username="media-other", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Own trip")
    other_place = Place.objects.create(owner=other, name="Other place")
    invalid_image = SimpleUploadedFile(
        "fake.png", b"not an image", content_type="image/png"
    )

    with override_settings(MEDIA_ROOT=tmp_path):
        invalid_response = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/", {"file": invalid_image}
        )
        place_response = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/",
            {"file": image_upload(), "place": str(other_place.id)},
        )

    assert invalid_response.status_code == 400
    assert "file" in invalid_response.json()["errors"]
    assert place_response.status_code == 400
    assert place_response.json()["errors"]["place"] == [
        "Choose a place saved to this trip."
    ]
    assert MediaAsset.objects.count() == 0


@pytest.mark.django_db
@override_settings(MEDIA_IMAGE_MAX_DIMENSION=600, MEDIA_IMAGE_WEBP_QUALITY=80)
def test_photo_upload_is_stored_exactly_as_sent(tmp_path):
    """The server must not re-encode what the browser already encoded.

    This used to assert the opposite. Uploads were compressed in the browser
    and compressed again here, which was two lossy passes and left `size_bytes`
    changing after the row existed — so a storage quota could never be exact.
    The browser now decides, and the bytes it sends are the bytes kept.
    """
    owner = User.objects.create_user(
        username="image-compression-owner",
        password="Password123!",
    )
    trip = Trip.objects.create(owner=owner, title="Compressed media trip")
    upload = large_image_upload()
    original_size = upload.size
    upload.seek(0)
    original_content = upload.read()
    upload.seek(0)

    with override_settings(MEDIA_ROOT=tmp_path):
        response = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/",
            {"file": upload, "compression": "original"},
        )

        assert response.status_code == 201
        assert response.json()["processing_status"] == "ready"
        # Nothing to claim: the bytes that arrived are the bytes being kept.
        assert process_next_media() is False

        media = MediaAsset.objects.get(id=response.json()["id"])
        assert media.original_filename == "large-memory.png"
        assert media.compression == MediaAsset.Compression.ORIGINAL
        assert media.content_type == "image/png"
        # Recorded at upload. Nothing backfills these any more.
        assert media.width == 1600
        assert media.height == 1000
        assert media.size_bytes == original_size
        assert media.processing_status == MediaAsset.ProcessingStatus.READY
        with media.file.open("rb") as stored_file:
            assert stored_file.read() == original_content


@pytest.mark.django_db
@override_settings(
    STORAGES={
        "default": {
            "BACKEND": "django.core.files.storage.InMemoryStorage",
        },
        "staticfiles": {
            "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage",
        },
    }
)
def test_media_upload_download_and_delete_do_not_require_a_local_path(django_capture_on_commit_callbacks):
    owner = User.objects.create_user(
        username="storage-independent-owner",
        password="Password123!",
    )
    trip = Trip.objects.create(owner=owner, title="Remote storage trip")

    upload_response = auth_client(owner).post(
        f"/api/v1/trips/{trip.id}/media/",
        {"file": image_upload("remote.png")},
    )

    assert upload_response.status_code == 201
    media_id = upload_response.json()["id"]
    media = MediaAsset.objects.get(id=media_id)
    assert media.processing_status == MediaAsset.ProcessingStatus.READY
    assert process_next_media() is False
    media.refresh_from_db()
    stored_name = media.file.name
    assert default_storage.exists(stored_name)

    download_response = auth_client(owner).get(
        f"/api/v1/media/{media_id}/download/"
    )

    assert download_response.status_code == 200
    downloaded_content = b"".join(download_response.streaming_content)
    with Image.open(BytesIO(downloaded_content)) as downloaded_image:
        downloaded_image.verify()
    assert download_response["Content-Type"] == media.content_type

    with django_capture_on_commit_callbacks(execute=True):
        delete_response = auth_client(owner).delete(f"/api/v1/media/{media_id}/")

    assert delete_response.status_code == 204
    drain_storage_queue()
    assert not default_storage.exists(stored_name)


@pytest.mark.django_db
def test_media_metadata_permissions_and_file_replacement(tmp_path):
    owner = User.objects.create_user(username="metadata-owner", password="Password123!")
    editor = User.objects.create_user(username="metadata-editor", password="Password123!")
    reader = User.objects.create_user(username="metadata-reader", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Shared media")
    first_place = Place.objects.create(owner=owner, name="First place")
    second_place = Place.objects.create(owner=owner, name="Second place")
    TripPlace.objects.create(trip=trip, place=first_place, category="venue")
    TripPlace.objects.create(trip=trip, place=second_place, category="venue")
    TripMembership.objects.create(
        trip=trip, user=editor, role=TripMembership.Role.EDITOR, invited_by=owner
    )
    TripMembership.objects.create(
        trip=trip, user=reader, role=TripMembership.Role.READER, invited_by=owner
    )

    with override_settings(MEDIA_ROOT=tmp_path):
        upload_response = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/",
            {
                "file": image_upload(),
                "source_filename": "phone-original.png",
                "place": str(first_place.id),
            },
        )
        media_id = upload_response.json()["id"]
        assert process_next_media() is False
        media = MediaAsset.objects.get(id=media_id)
        original_stored_name = media.file.name

        reader_patch = auth_client(reader).patch(
            f"/api/v1/media/{media_id}/", {"title": "Nope"}, format="json"
        )
        editor_patch = auth_client(editor).patch(
            f"/api/v1/media/{media_id}/",
            {
                "title": "Edited title",
                "place": str(second_place.id),
                "captured_at": "2026-08-24T12:30:00Z",
            },
            format="json",
        )
        replacement = auth_client(editor).patch(
            f"/api/v1/media/{media_id}/",
            {"file": image_upload("replacement.png")},
            format="multipart",
        )

        assert reader_patch.status_code == 403
        assert editor_patch.status_code == 200
        assert editor_patch.json()["title"] == "Edited title"
        assert editor_patch.json()["place"] == str(second_place.id)
        assert replacement.status_code == 400
        media.refresh_from_db()
        assert media.original_filename == "phone-original.png"
        assert media.file.name == original_stored_name


# --- Storage plans -----------------------------------------------------------


def set_plan(user, plan="free", **overrides):
    from apps.accounts.models import UserPlan

    return UserPlan.objects.create(user=user, plan=plan, **overrides)


@pytest.mark.django_db
def test_allowance_falls_back_to_the_default_plan_without_a_row():
    from apps.accounts.storage import trip_allowance_bytes

    owner = User.objects.create_user(username="planless", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="No plan trip")

    # No UserPlan row is the normal state for every existing account, so it has
    # to resolve rather than raise.
    assert trip_allowance_bytes(trip) == settings.STORAGE_PLANS["free"]["per_trip_bytes"]


@pytest.mark.django_db
def test_trip_override_beats_the_user_plan():
    from apps.accounts.storage import trip_allowance_bytes

    owner = User.objects.create_user(username="overridden", password="Password123!")
    set_plan(owner, "traveller")
    trip = Trip.objects.create(owner=owner, title="Special trip")

    assert trip_allowance_bytes(trip) == settings.STORAGE_PLANS["traveller"]["per_trip_bytes"]

    trip.storage_override_bytes = 999
    trip.save(update_fields=["storage_override_bytes"])
    trip.refresh_from_db()
    assert trip_allowance_bytes(trip) == 999


@pytest.mark.django_db
def test_shared_trip_uses_the_owners_plan_not_the_uploaders():
    """The rule the whole design rests on.

    An editor spends the owner's storage. Resolving against the uploader would
    block a free-tier editor on a paid trip, and let a paid editor overfill a
    free one.
    """
    from apps.accounts.storage import trip_allowance_bytes

    owner = User.objects.create_user(username="free-owner", password="Password123!")
    editor = User.objects.create_user(username="paid-editor", password="Password123!")
    set_plan(editor, "archivist")
    trip = Trip.objects.create(owner=owner, title="Shared trip")
    TripMembership.objects.create(
        trip=trip,
        user=editor,
        role=TripMembership.Role.EDITOR,
        invited_by=owner,
    )

    assert trip_allowance_bytes(trip) == settings.STORAGE_PLANS["free"]["per_trip_bytes"]


@pytest.mark.django_db
def test_upload_over_the_trip_allowance_is_refused_with_the_numbers(tmp_path):
    owner = User.objects.create_user(username="tight-quota", password="Password123!")
    trip = Trip.objects.create(
        owner=owner,
        title="Tiny trip",
        storage_override_bytes=1,
    )

    with override_settings(MEDIA_ROOT=tmp_path):
        response = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/",
            {"file": image_upload()},
        )

    assert response.status_code == 409
    body = response.json()
    assert body["code"] == "storage_quota_exceeded"
    assert body["scope"] == "trip"
    assert body["allowance_bytes"] == 1
    assert body["required_bytes"] > 1
    assert not MediaAsset.objects.filter(trip=trip).exists()


@pytest.mark.django_db
def test_account_ceiling_refuses_even_when_the_trip_has_room(tmp_path):
    """Naming which limit bound matters.

    "Out of space" is not actionable when the trip is nearly empty: deleting
    from this trip would not help, and the person needs to know that.
    """
    owner = User.objects.create_user(username="ceiling", password="Password123!")
    set_plan(owner, "free", per_trip_override_bytes=10 * 1024 * 1024, account_override_bytes=1)
    trip = Trip.objects.create(owner=owner, title="Roomy trip")

    with override_settings(MEDIA_ROOT=tmp_path):
        response = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/",
            {"file": image_upload()},
        )

    assert response.status_code == 409
    assert response.json()["scope"] == "account"


@pytest.mark.django_db
def test_going_over_quota_blocks_uploads_but_keeps_media_readable(tmp_path):
    owner = User.objects.create_user(username="downgraded", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Downgraded trip")

    with override_settings(MEDIA_ROOT=tmp_path):
        first = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/",
            {"file": image_upload("kept.png")},
        )
        assert first.status_code == 201
        media_id = first.json()["id"]

        # Simulate an admin lowering the allowance below what is already stored.
        trip.storage_override_bytes = 1
        trip.save(update_fields=["storage_override_bytes"])

        blocked = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/",
            {"file": image_upload("blocked.png")},
        )
        listing = auth_client(owner).get(f"/api/v1/trips/{trip.id}/media/")
        download = auth_client(owner).get(f"/api/v1/media/{media_id}/download/")

    assert blocked.status_code == 409
    # Nothing already saved is hidden or deleted.
    assert listing.status_code == 200
    assert listing.json()["count"] == 1
    assert download.status_code == 200


@pytest.mark.django_db
def test_storage_endpoint_reports_both_limits(tmp_path):
    owner = User.objects.create_user(username="reporter", password="Password123!")
    set_plan(owner, "traveller")
    trip = Trip.objects.create(owner=owner, title="Reported trip")

    with override_settings(MEDIA_ROOT=tmp_path):
        auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/", {"file": image_upload()}
        )
        response = auth_client(owner).get(f"/api/v1/trips/{trip.id}/storage/")

    assert response.status_code == 200
    body = response.json()
    assert body["plan"] == "traveller"
    assert body["trip"]["used_bytes"] > 0
    assert body["trip"]["allowance_bytes"] == settings.STORAGE_PLANS["traveller"]["per_trip_bytes"]
    assert body["account"]["allowance_bytes"] == settings.STORAGE_PLANS["traveller"]["account_bytes"]
    # The tighter of the two, so the client never has to work it out.
    assert body["remaining_bytes"] == min(
        body["trip"]["remaining_bytes"], body["account"]["remaining_bytes"]
    )
    assert body["is_over"] is False
    assert body["can_upload"] is True


@pytest.mark.django_db
def test_download_flag_switches_the_disposition(tmp_path):
    owner = User.objects.create_user(username="downloader", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Download trip")

    with override_settings(MEDIA_ROOT=tmp_path):
        created = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/",
            {"file": image_upload("holiday.png")},
        )
        media_id = created.json()["id"]
        inline = auth_client(owner).get(f"/api/v1/media/{media_id}/download/")
        attached = auth_client(owner).get(
            f"/api/v1/media/{media_id}/download/?download=1"
        )

    assert inline["Content-Disposition"] == 'inline; filename="holiday.png"'
    assert attached["Content-Disposition"] == 'attachment; filename="holiday.png"'
