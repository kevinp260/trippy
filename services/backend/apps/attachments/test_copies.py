from io import BytesIO, StringIO
from pathlib import Path

import pytest
from django.contrib.auth import get_user_model
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.db.models import QuerySet
from django.test import override_settings
from PIL import Image

from apps.sharing.models import TripMembership
from apps.trips.models import Trip

from .copies import make_next_copies, store_copies
from .images import make_copies
from .models import MediaAsset
from .tests import auth_client, drain_storage_queue, image_upload, video_upload


User = get_user_model()
ORIENTATION = 0x0112


def phone_photo(size=(4000, 3000), orientation=6) -> bytes:
    """A photo as a phone writes it: large, on its side, with its camera noted."""
    exif = Image.Exif()
    exif[ORIENTATION] = orientation
    exif[0x010F] = "A phone"
    content = BytesIO()
    noise = Image.effect_noise(size, 60).convert("RGB")
    noise.save(content, format="JPEG", quality=92, exif=exif)
    return content.getvalue()


def photo_upload(content=None, name="IMG_0001.jpg"):
    return SimpleUploadedFile(name, content or phone_photo(), content_type="image/jpeg")


def test_copies_are_smaller_upright_and_say_nothing_about_the_camera():
    content = phone_photo()
    copies = make_copies(BytesIO(content), len(content))

    assert set(copies) == {"small", "screen"}
    for size, longest in (("small", 720), ("screen", 1600)):
        with Image.open(BytesIO(copies[size])) as image:
            assert image.format == "WEBP"
            # Written lying down, meant to be seen standing up.
            assert image.height == longest
            assert image.width < image.height
            assert not image.getexif()
        assert len(copies[size]) < len(content)


def test_a_photo_that_is_already_small_gets_no_copy_for_the_screen():
    content = image_upload().read()
    copies = make_copies(BytesIO(content), len(content))

    assert set(copies) == {"small"}
    with Image.open(BytesIO(copies["small"])) as image:
        assert image.size == (24, 16)


def test_a_photo_that_cannot_be_read_is_refused():
    with pytest.raises(ValueError):
        make_copies(BytesIO(b"not a picture"), 13)


@pytest.mark.django_db
def test_the_worker_makes_copies_and_leaves_the_file_as_it_was(
    tmp_path, django_capture_on_commit_callbacks
):
    owner = User.objects.create_user(username="copies-owner", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Copies trip")
    content = phone_photo()

    with override_settings(MEDIA_ROOT=tmp_path):
        client = auth_client(owner)
        created = client.post(
            f"/api/v1/trips/{trip.id}/media/", {"file": photo_upload(content)}
        ).json()
        assert created["copies"] == []
        assert created["copies_pending"] is True
        address = f"/api/v1/media/{created['id']}/download/"

        # Asking for a size before it is there gives the file, not an error,
        # and the browser must not keep that answer under this address.
        early = client.get(f"{address}?size=small")
        assert early.status_code == 200
        assert b"".join(early.streaming_content) == content
        assert early["Cache-Control"] == "private, no-cache"

        assert make_next_copies() is True
        assert make_next_copies() is False

        listed = client.get(f"/api/v1/trips/{trip.id}/media/").json()["results"][0]
        assert listed["copies"] == ["small", "screen"]
        assert listed["copies_pending"] is False
        # What somebody chose to keep is what counts towards their allowance.
        assert listed["size_bytes"] == len(content)

        small = client.get(f"{address}?size=small")
        assert small["Content-Type"] == "image/webp"
        assert "immutable" in small["Cache-Control"]
        assert len(b"".join(small.streaming_content)) < len(content)

        original = client.get(address)
        assert b"".join(original.streaming_content) == content
        assert small["ETag"] != original["ETag"]

        media = MediaAsset.objects.get(id=created["id"])
        paths = [media.file.path, media.small_file.path, media.screen_file.path]
        assert all(Path(path).exists() for path in paths)
        with django_capture_on_commit_callbacks(execute=True):
            client.delete(f"/api/v1/media/{media.id}/")
        drain_storage_queue()
        assert not any(Path(path).exists() for path in paths)


@pytest.mark.django_db
def test_copies_are_as_private_as_the_photo(tmp_path):
    owner = User.objects.create_user(username="private-owner", password="Password123!")
    outsider = User.objects.create_user(username="private-other", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Private trip")

    with override_settings(MEDIA_ROOT=tmp_path):
        created = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/", {"file": photo_upload()}
        ).json()
        make_next_copies()
        address = f"/api/v1/media/{created['id']}/download/?size=small"

        assert auth_client(outsider).get(address).status_code == 404
        assert auth_client(owner).get(address).status_code == 200


@pytest.mark.django_db
def test_a_photo_the_worker_cannot_read_is_tried_once_and_still_shown(tmp_path):
    owner = User.objects.create_user(username="broken-owner", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Broken trip")

    with override_settings(MEDIA_ROOT=tmp_path):
        created = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/", {"file": photo_upload()}
        ).json()
        media = MediaAsset.objects.get(id=created["id"])
        sound = Path(media.file.path).read_bytes()
        Path(media.file.path).write_bytes(b"damaged since")

        assert make_next_copies() is True
        assert make_next_copies() is False

        listed = auth_client(owner).get(f"/api/v1/media/{media.id}/").json()
        assert listed["copies"] == []
        assert listed["copies_pending"] is False
        assert listed["processing_status"] == "ready"

        # Once whatever was wrong is put right, it can be asked for again.
        Path(media.file.path).write_bytes(sound)
        call_command("process_media_queue", "--retry", stdout=StringIO())
        assert make_next_copies() is True
        listed = auth_client(owner).get(f"/api/v1/media/{media.id}/").json()
        assert listed["copies"] == ["small", "screen"]


@pytest.mark.django_db
@pytest.mark.parametrize("failing", ["storage", "database", "deleted"])
def test_copies_nothing_points_at_do_not_stay_behind(tmp_path, monkeypatch, failing):
    """They are pictures of somebody, and no later delete would find them."""
    owner = User.objects.create_user(username="orphan-owner", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Orphan trip")

    with override_settings(MEDIA_ROOT=tmp_path):
        created = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/", {"file": photo_upload()}
        ).json()
        media = MediaAsset.objects.get(id=created["id"])
        folder = Path(media.file.path).parent
        before = set(folder.iterdir())

        with monkeypatch.context() as patch:
            if failing == "storage":
                save = default_storage.save

                def fail_on_the_second(name, content, **kwargs):
                    if "-screen-" in name:
                        raise OSError("The storage is away")
                    return save(name, content, **kwargs)

                patch.setattr(media.small_file.storage, "save", fail_on_the_second, raising=False)
            elif failing == "database":
                def fail(*args, **kwargs):
                    raise RuntimeError("The row could not be changed")

                patch.setattr(QuerySet, "update", fail)
            else:
                MediaAsset.objects.filter(id=media.id).delete()

            if failing == "deleted":
                assert store_copies(media, {"small": b"a", "screen": b"b"}) is False
            else:
                with pytest.raises((OSError, RuntimeError)):
                    store_copies(media, {"small": b"a", "screen": b"b"})

        drain_storage_queue()
        assert set(folder.iterdir()) <= before


@pytest.mark.django_db
def test_the_command_works_through_photos_from_before_there_were_copies(tmp_path):
    owner = User.objects.create_user(username="backlog-owner", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Backlog trip")

    with override_settings(MEDIA_ROOT=tmp_path):
        for number in range(3):
            auth_client(owner).post(
                f"/api/v1/trips/{trip.id}/media/",
                {"file": image_upload(f"{number}.png")},
            )

        before = StringIO()
        call_command("process_media_queue", "--status", stdout=before)
        assert "0 of 3" in before.getvalue()

        call_command("process_media_queue", "--once")
        # Running it again finds nothing to do and changes nothing.
        call_command("process_media_queue", "--once")

        after = StringIO()
        call_command("process_media_queue", "--status", stdout=after)
        assert "3 of 3" in after.getvalue()
        assert "Still to do: 0" in after.getvalue()


@pytest.mark.django_db
def test_a_video_gets_its_picture_once_from_somebody_who_may_edit(tmp_path):
    owner = User.objects.create_user(username="late-owner", password="Password123!")
    reader = User.objects.create_user(username="late-reader", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Late trip")
    TripMembership.objects.create(
        trip=trip, user=reader, role=TripMembership.Role.READER, invited_by=owner
    )

    with override_settings(MEDIA_ROOT=tmp_path):
        client = auth_client(owner)
        created = client.post(
            f"/api/v1/trips/{trip.id}/media/", {"file": video_upload()}
        ).json()
        address = f"/api/v1/media/{created['id']}/poster/"

        assert auth_client(reader).post(address, {"poster": photo_upload()}).status_code == 403
        not_a_picture = SimpleUploadedFile("poster.jpg", b"no", content_type="image/jpeg")
        assert client.post(address, {"poster": not_a_picture}).status_code == 400
        assert client.post(address, {"poster": photo_upload()}).status_code == 204
        first = MediaAsset.objects.get(id=created["id"]).small_file.name
        assert first

        assert client.post(address, {"poster": image_upload()}).status_code == 204
        assert MediaAsset.objects.get(id=created["id"]).small_file.name == first

        listed = client.get(f"/api/v1/media/{created['id']}/").json()
        assert listed["copies"] == ["small"]
        assert listed["copies_pending"] is False
        poster = client.get(f"/api/v1/media/{created['id']}/download/?size=small")
        assert poster["Content-Type"] == "image/webp"
