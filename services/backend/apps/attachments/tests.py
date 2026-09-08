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
        # Reusable by the viewer's own browser, invisible to any shared cache.
        assert owner_download["Cache-Control"] == (
            f"private, max-age={settings.MEDIA_CACHE_MAX_AGE_SECONDS}, immutable"
        )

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


def video_upload(name="clip.mp4", content_type="video/mp4", size_bytes=2048, header=None):
    """A file the sniff in `validate_file` will accept as video.

    Real enough for the check that matters: an ISO base-media file announces
    itself with a `ftyp` box four bytes in, and that is what the serializer
    looks for. The payload after it is filler — nothing here decodes video.
    """
    if header is None:
        header = b"\x00\x00\x00\x20ftypisom\x00\x00\x02\x00isomiso2avc1mp41"
    body = header + b"\x00" * max(size_bytes - len(header), 0)
    return SimpleUploadedFile(name, body, content_type=content_type)


@pytest.mark.django_db
def test_video_upload_is_accepted_and_stored(tmp_path):
    """The case that was reported as failing, at the size it was reported at."""
    owner = User.objects.create_user(username="video-owner", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Video trip")

    with override_settings(MEDIA_ROOT=tmp_path):
        # 30MB, which is over FILE_UPLOAD_MAX_MEMORY_SIZE, so Django spools it
        # to a temporary file and the storage backend has to move it across
        # devices rather than write it from memory.
        response = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/",
            {"file": video_upload(size_bytes=30 * 1024 * 1024), "title": "The clip"},
        )

        assert response.status_code == 201, response.json()
        body = response.json()
        assert body["media_type"] == "video"
        assert body["size_bytes"] == 30 * 1024 * 1024
        # Videos are not queued: the worker only claims photos.
        assert body["processing_status"] == "ready"
        assert process_next_media() is False

        asset = MediaAsset.objects.get(id=body["id"])
        assert default_storage.exists(asset.file.name)


@pytest.mark.django_db
def test_video_upload_accepts_the_types_browsers_actually_report(tmp_path):
    """The browser's Content-Type is a guess, and it guesses badly.

    A file dragged in from a network share, an `.m4v`, or anything the OS has
    no mapping for arrives as `application/octet-stream` or a vendor spelling.
    The bytes say what it is; the header only says what the browser thought.
    """
    owner = User.objects.create_user(username="video-types", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Video type trip")

    reported = [
        ("clip.mp4", "video/mp4"),
        ("clip.mp4", "application/octet-stream"),
        ("clip.m4v", "video/x-m4v"),
        ("clip.mov", "video/quicktime"),
        ("clip.mp4", ""),
    ]

    with override_settings(MEDIA_ROOT=tmp_path):
        for index, (name, content_type) in enumerate(reported):
            response = auth_client(owner).post(
                f"/api/v1/trips/{trip.id}/media/",
                {"file": video_upload(name=name, content_type=content_type), "title": f"Clip {index}"},
            )
            assert response.status_code == 201, (name, content_type, response.json())
            assert response.json()["media_type"] == "video"
            # Whatever was reported, the record says what the bytes are.
            assert response.json()["content_type"] in {
                "video/mp4",
                "video/quicktime",
                "video/webm",
            }


@pytest.mark.django_db
def test_legacy_quicktime_containers_are_accepted(tmp_path):
    """A .mov need not start with `ftyp`.

    QuickTime files written before the ISO format settled begin with any
    top-level atom — `moov`, `wide`, `free`, `mdat`. They are exactly what an
    older camera or an iPhone export produces, both extensions the upload form
    already offers, and the sniff used to reject every one of them.
    """
    owner = User.objects.create_user(username="video-legacy", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Legacy video trip")

    with override_settings(MEDIA_ROOT=tmp_path):
        for atom in (b"moov", b"wide", b"free", b"mdat", b"pnot", b"skip"):
            header = b"\x00\x00\x00\x10" + atom + b"\x00" * 8
            response = auth_client(owner).post(
                f"/api/v1/trips/{trip.id}/media/",
                {
                    "file": video_upload(
                        name=f"{atom.decode()}.mov",
                        content_type="video/quicktime",
                        header=header,
                    ),
                },
            )
            assert response.status_code == 201, (atom, response.json())


@pytest.mark.django_db
def test_video_upload_still_rejects_files_that_are_not_video(tmp_path):
    """Widening what is accepted must not stop the sniff being the real check."""
    owner = User.objects.create_user(username="video-reject", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Video reject trip")

    with override_settings(MEDIA_ROOT=tmp_path):
        # An executable wearing a video extension and a video content type.
        disguised = SimpleUploadedFile(
            "payload.mp4", b"MZ\x90\x00" + b"\x00" * 1024, content_type="video/mp4"
        )
        response = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/", {"file": disguised}
        )
        assert response.status_code == 400
        assert "file" in response.json()["errors"]

        # An extension nobody offered.
        response = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/",
            {"file": video_upload(name="clip.avi", content_type="video/mp4")},
        )
        assert response.status_code == 400


@pytest.mark.django_db
def test_a_video_created_outside_the_upload_form_is_not_stuck_pending(tmp_path):
    """The worker claims photos only, so PENDING on a video never resolves.

    Reachable through the admin, which registers this model. The download view
    refuses anything not ready, so such a row would 409 for as long as it
    existed.
    """
    owner = User.objects.create_user(username="video-admin", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Admin video trip")

    with override_settings(MEDIA_ROOT=tmp_path):
        asset = MediaAsset.objects.create(
            owner=owner,
            trip=trip,
            file=video_upload(),
            original_filename="clip.mp4",
            content_type="video/mp4",
            media_type=MediaAsset.MediaType.VIDEO,
            size_bytes=2048,
        )

        assert asset.processing_status == MediaAsset.ProcessingStatus.READY
        assert process_next_media() is False
        download = auth_client(owner).get(f"/api/v1/media/{asset.id}/download/")
        assert download.status_code == 200

    # A photo keeps the default, because a photo really is waiting for the worker.
    photo = MediaAsset(owner=owner, trip=trip, media_type=MediaAsset.MediaType.PHOTO)
    assert photo.processing_status == MediaAsset.ProcessingStatus.PENDING


@pytest.mark.django_db
def test_the_uploader_is_recorded_and_does_not_move_with_the_trip(tmp_path):
    """Custody and authorship are different facts, and only one of them moves.

    `transfer_trip` reassigns `owner` so a departing account cannot take a
    shared trip's memories with it. Crediting the recipient for the photos as
    well would be the wrong answer to a different question.
    """
    from apps.accounts.transfer import transfer_trip

    uploader = User.objects.create_user(username="the-uploader", password="Password123!")
    editor = User.objects.create_user(username="the-editor", password="Password123!")
    trip = Trip.objects.create(owner=uploader, title="Shared trip")
    TripMembership.objects.create(
        trip=trip, user=editor, role=TripMembership.Role.EDITOR, invited_by=uploader
    )

    with override_settings(MEDIA_ROOT=tmp_path):
        response = auth_client(uploader).post(
            f"/api/v1/trips/{trip.id}/media/", {"file": image_upload()}
        )
        assert response.status_code == 201
        assert response.json()["uploaded_by_name"] == "the-uploader"

        asset = MediaAsset.objects.get(id=response.json()["id"])
        assert asset.uploaded_by == uploader

        transfer_trip(trip, editor)

        asset.refresh_from_db()
        assert asset.owner == editor, "custody follows the trip"
        assert asset.uploaded_by == uploader, "authorship does not"


@pytest.mark.django_db
def test_deleting_the_uploader_anonymises_rather_than_deletes(tmp_path):
    """Privacy Policy 10.3, kept by the schema.

    The media belongs to the shared trip and stays; the name attached to it
    goes. SET_NULL is what makes that automatic rather than a cleanup step
    somebody has to remember.
    """
    from apps.accounts.deletion import delete_account
    from apps.accounts.transfer import transfer_trip

    uploader = User.objects.create_user(username="departing", password="Password123!")
    editor = User.objects.create_user(username="staying", password="Password123!")
    trip = Trip.objects.create(owner=editor, title="Their shared trip")
    TripMembership.objects.create(
        trip=trip, user=uploader, role=TripMembership.Role.EDITOR, invited_by=editor
    )

    with override_settings(MEDIA_ROOT=tmp_path):
        response = auth_client(uploader).post(
            f"/api/v1/trips/{trip.id}/media/", {"file": image_upload()}
        )
        assert response.status_code == 201
        asset_id = response.json()["id"]

        transfer_trip(trip, editor) if trip.owner_id != editor.pk else None
        delete_account(uploader)

        asset = MediaAsset.objects.get(id=asset_id)
        assert asset.uploaded_by is None
        assert asset.owner == editor
        assert default_storage.exists(asset.file.name), "the photo stays with the trip"

        listed = auth_client(editor).get(f"/api/v1/trips/{trip.id}/media/").json()
        assert listed["results"][0]["uploaded_by_name"] is None


@pytest.mark.django_db
def test_memories_uploaded_before_the_field_report_no_uploader(tmp_path):
    """Null, not a guess. `owner` is the wrong answer and would look right."""
    owner = User.objects.create_user(username="legacy-owner", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Legacy trip")

    with override_settings(MEDIA_ROOT=tmp_path):
        response = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/", {"file": image_upload()}
        )
        MediaAsset.objects.filter(id=response.json()["id"]).update(uploaded_by=None)

        listed = auth_client(owner).get(f"/api/v1/trips/{trip.id}/media/").json()
        assert listed["results"][0]["uploaded_by_name"] is None


@pytest.mark.django_db
def test_media_files_may_be_kept_by_the_browser_that_downloaded_them(tmp_path):
    """A media URL and its bytes are the same thing, permanently.

    The file cannot be replaced and the storage key is the asset's UUID, so
    there is nothing a cached copy could become wrong about. Before this, every
    thumbnail on a memories page was downloaded again on every visit.
    """
    owner = User.objects.create_user(username="cache-owner", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Cache trip")

    with override_settings(MEDIA_ROOT=tmp_path, MEDIA_CACHE_MAX_AGE_SECONDS=604800):
        created = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/", {"file": image_upload()}
        )
        download = auth_client(owner).get(f"/api/v1/media/{created.json()['id']}/download/")

        assert download.status_code == 200
        cache_control = download["Cache-Control"]
        assert "max-age=604800" in cache_control
        assert "immutable" in cache_control
        # Never a shared cache: these are somebody's tickets and passport scans.
        assert "private" in cache_control
        assert "public" not in cache_control


@pytest.mark.django_db
def test_the_media_list_answers_304_when_nothing_has_changed(tmp_path):
    owner = User.objects.create_user(username="etag-owner", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Etag trip")

    with override_settings(MEDIA_ROOT=tmp_path):
        auth_client(owner).post(f"/api/v1/trips/{trip.id}/media/", {"file": image_upload()})

        first = auth_client(owner).get(f"/api/v1/trips/{trip.id}/media/")
        assert first.status_code == 200
        etag = first["ETag"]
        assert etag
        assert first["Cache-Control"] == "private, no-cache"

        again = auth_client(owner).get(
            f"/api/v1/trips/{trip.id}/media/", HTTP_IF_NONE_MATCH=etag
        )
        assert again.status_code == 304
        assert again["ETag"] == etag
        assert not again.content

        # An upload changes the count.
        auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/", {"file": image_upload("second.png")}
        )
        after_upload = auth_client(owner).get(
            f"/api/v1/trips/{trip.id}/media/", HTTP_IF_NONE_MATCH=etag
        )
        assert after_upload.status_code == 200
        assert after_upload["ETag"] != etag


@pytest.mark.django_db
def test_the_list_etag_notices_an_edit_and_a_deletion(tmp_path):
    """Count alone would miss an edit; the newest timestamp alone would miss a
    deletion. The tag is both, which is why it is both."""
    owner = User.objects.create_user(username="etag-changes", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Etag change trip")

    with override_settings(MEDIA_ROOT=tmp_path):
        created = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/", {"file": image_upload()}
        ).json()
        auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/", {"file": image_upload("other.png")}
        )

        before = auth_client(owner).get(f"/api/v1/trips/{trip.id}/media/")["ETag"]

        # Renaming one leaves the count alone and moves the timestamp.
        auth_client(owner).patch(
            f"/api/v1/media/{created['id']}/", {"title": "Renamed"}, format="json"
        )
        after_edit = auth_client(owner).get(f"/api/v1/trips/{trip.id}/media/")["ETag"]
        assert after_edit != before

        # Deleting one leaves the newest timestamp alone and moves the count.
        auth_client(owner).delete(f"/api/v1/media/{created['id']}/")
        after_delete = auth_client(owner).get(f"/api/v1/trips/{trip.id}/media/")["ETag"]
        assert after_delete != after_edit


@pytest.mark.django_db
def test_a_filtered_list_is_a_different_list(tmp_path):
    """Same path, different rows. An ETag blind to the query string would serve
    the unfiltered gallery as the answer to a place filter."""
    owner = User.objects.create_user(username="etag-filter", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Etag filter trip")
    place = Place.objects.create(owner=owner, name="A square")
    TripPlace.objects.create(trip=trip, place=place, category="venue")

    with override_settings(MEDIA_ROOT=tmp_path):
        auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/",
            {"file": image_upload(), "place": str(place.id)},
        )

        everything = auth_client(owner).get(f"/api/v1/trips/{trip.id}/media/")["ETag"]
        filtered = auth_client(owner).get(
            f"/api/v1/trips/{trip.id}/media/?place={place.id}"
        )["ETag"]
        assert everything != filtered

        # And the filtered one still revalidates against itself.
        repeat = auth_client(owner).get(
            f"/api/v1/trips/{trip.id}/media/?place={place.id}",
            HTTP_IF_NONE_MATCH=filtered,
        )
        assert repeat.status_code == 304
