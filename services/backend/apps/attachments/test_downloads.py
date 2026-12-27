"""Parts of a file: what a video player asks for, and what it must not get."""

from types import SimpleNamespace

import pytest
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.trips.models import Trip

from .downloads import RangeNotSatisfiable, StoredPart, parse_range
from .models import MediaAsset


BYTES = b"\x00\x00\x00\x18ftypmp42" + bytes(range(256)) * 8


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        (None, None),
        ("", None),
        ("bytes=0-", (0, 99)),
        ("bytes=0-9", (0, 9)),
        ("bytes=90-500", (90, 99)),
        ("bytes=-10", (90, 99)),
        ("bytes=-500", (0, 99)),
        # Not a range this server answers in parts, so the whole file.
        ("bytes=-", None),
        ("bytes=9-3", None),
        ("bytes=0-1,5-6", None),
        ("items=0-5", None),
    ],
)
def test_parse_range(header, expected):
    assert parse_range(header, 100) == expected


@pytest.mark.parametrize("header", ["bytes=100-", "bytes=-0"])
def test_a_range_past_the_end_is_refused(header):
    with pytest.raises(RangeNotSatisfiable):
        parse_range(header, 100)


def test_object_storage_is_asked_for_the_part_and_nothing_more():
    asked = []

    class Body:
        closed = False

        def iter_chunks(self, size):
            yield b"part"

        def close(self):
            self.closed = True

    body = Body()
    remote = SimpleNamespace(
        content_length=1000, get=lambda Range: asked.append(Range) or {"Body": body}
    )

    class S3File:
        obj = remote

        def read(self, *_):
            raise AssertionError("This fetches the whole object first.")

        def close(self):
            pass

    field_file = SimpleNamespace(
        name="trips/a/media/b.mp4",
        storage=SimpleNamespace(open=lambda name, mode: S3File()),
    )
    part = StoredPart(field_file)
    assert (part.size, asked) == (1000, [])
    part.start, part.end = 100, 199
    assert b"".join(part) == b"part"
    part.close()
    assert asked == ["bytes=100-199"]
    assert body.closed


@pytest.fixture
def video(db, tmp_path):
    with override_settings(MEDIA_ROOT=tmp_path):
        user = get_user_model().objects.create_user(username="viewer", password="Password123!")
        trip = Trip.objects.create(owner=user, title="Rome")
        asset = MediaAsset.objects.create(
            owner=user,
            trip=trip,
            file=SimpleUploadedFile("clip.mp4", BYTES, content_type="video/mp4"),
            original_filename="clip.mp4",
            content_type="video/mp4",
            media_type=MediaAsset.MediaType.VIDEO,
            size_bytes=len(BYTES),
        )
        client = APIClient()
        client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(user).access_token}"
        )
        yield client, f"/api/v1/media/{asset.id}/download/"


def test_a_video_is_sent_in_the_parts_a_player_asks_for(video):
    client, url = video
    whole = client.get(url)
    assert whole.status_code == 200
    assert whole["Accept-Ranges"] == "bytes"
    assert b"".join(whole.streaming_content) == BYTES

    middle = client.get(url, HTTP_RANGE="bytes=10-19")
    assert middle.status_code == 206
    assert middle["Content-Range"] == f"bytes 10-19/{len(BYTES)}"
    assert middle["Content-Length"] == "10"
    assert middle["Cache-Control"] == whole["Cache-Control"]
    assert b"".join(middle.streaming_content) == BYTES[10:20]

    end = client.get(url, HTTP_RANGE="bytes=-5")
    assert b"".join(end.streaming_content) == BYTES[-5:]

    past = client.get(url, HTTP_RANGE=f"bytes={len(BYTES)}-")
    assert past.status_code == 416
    assert past["Content-Range"] == f"bytes */{len(BYTES)}"


def test_a_file_the_browser_already_has_is_not_sent_again(video):
    client, url = video
    etag = client.get(url)["ETag"]
    assert client.get(url, HTTP_IF_NONE_MATCH=etag).status_code == 304
    assert client.get(url, HTTP_RANGE="bytes=0-3", HTTP_IF_RANGE=etag).status_code == 206
    assert client.get(url, HTTP_RANGE="bytes=0-3", HTTP_IF_RANGE='"other"').status_code == 200


def test_a_part_needs_the_same_access_as_the_file(video):
    _client, url = video
    stranger = get_user_model().objects.create_user(username="stranger", password="Password123!")
    client = APIClient()
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(stranger).access_token}"
    )
    assert client.get(url, HTTP_RANGE="bytes=0-9").status_code == 404
    assert APIClient().get(url, HTTP_RANGE="bytes=0-9").status_code == 401
