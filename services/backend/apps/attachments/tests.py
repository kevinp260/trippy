from io import BytesIO
from pathlib import Path

import pytest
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

from .models import MediaAsset, TimelineItemAttachment
from .processing import process_next_media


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
def test_trip_media_upload_list_download_and_delete_are_private(tmp_path):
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
        assert upload_response.json()["width"] is None
        assert upload_response.json()["height"] is None
        assert upload_response.json()["original_filename"] == "memory.png"
        assert upload_response.json()["processing_status"] == "pending"

        pending_download = auth_client(reader).get(
            f"/api/v1/media/{media_id}/download/"
        )
        assert pending_download.status_code == 409
        assert process_next_media() is True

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
        delete_response = auth_client(owner).delete(f"/api/v1/media/{media_id}/")

        assert delete_response.status_code == 204
        assert not MediaAsset.objects.filter(id=media_id).exists()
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
def test_photo_upload_is_resized_and_compressed_to_webp(tmp_path):
    owner = User.objects.create_user(
        username="image-compression-owner",
        password="Password123!",
    )
    trip = Trip.objects.create(owner=owner, title="Compressed media trip")
    upload = large_image_upload()
    original_size = upload.size

    with override_settings(MEDIA_ROOT=tmp_path):
        response = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/",
            {"file": upload},
        )

        assert response.status_code == 201
        assert response.json()["processing_status"] == "pending"
        assert process_next_media() is True

        media = MediaAsset.objects.get(id=response.json()["id"])
        assert media.original_filename == "large-memory.png"
        assert media.content_type == "image/webp"
        assert media.width == 600
        assert media.height == 375
        assert media.size_bytes < original_size
        assert media.processing_status == MediaAsset.ProcessingStatus.READY
        assert media.file.name.endswith(".webp")
        with media.file.open("rb") as stored_file:
            stored_content = stored_file.read()
        assert stored_content[:4] == b"RIFF"
        assert stored_content[8:12] == b"WEBP"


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
def test_media_upload_download_and_delete_do_not_require_a_local_path():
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
    assert media.processing_status == MediaAsset.ProcessingStatus.PENDING
    assert process_next_media() is True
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

    delete_response = auth_client(owner).delete(f"/api/v1/media/{media_id}/")

    assert delete_response.status_code == 204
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
        assert process_next_media() is True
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
