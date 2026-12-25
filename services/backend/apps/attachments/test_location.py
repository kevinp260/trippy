"""Location is blanked from every stored photo and video, and nothing else moves."""

import struct
from io import BytesIO

import pytest
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import ExifTags, Image, ImageChops

from apps.trips.models import Trip

from .location import strip_location
from .models import MediaAsset
from .tests import auth_client

User = get_user_model()

TAKEN = "2026:11:05 14:32:10"
GPS = {
    ExifTags.GPS.GPSLatitudeRef: "N",
    ExifTags.GPS.GPSLatitude: (41.0, 54.0, 7.5),
    ExifTags.GPS.GPSLongitudeRef: "E",
    ExifTags.GPS.GPSLongitude: (12.0, 27.0, 13.25),
    ExifTags.GPS.GPSAltitude: 21.0,
}
XMP = (
    b'<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF><rdf:Description '
    b'exif:GPSLatitude="41,54.125N" exif:GPSLongitude="12,27.220E">'
    b"<exif:GPSAltitude>21/1</exif:GPSAltitude><dc:title>Trastevere</dc:title>"
    b"</rdf:Description></rdf:RDF></x:xmpmeta>"
)


def exif_with_location():
    exif = Image.Exif()
    exif[ExifTags.Base.Orientation] = 6
    exif[ExifTags.Base.DateTime] = TAKEN
    exif[ExifTags.IFD.Exif] = {
        ExifTags.Base.DateTimeOriginal: TAKEN,
        ExifTags.Base.OffsetTimeOriginal: "+01:00",
    }
    exif[ExifTags.IFD.GPSInfo] = GPS
    return exif


def photo(fmt):
    image = Image.effect_noise((64, 48), 60).convert("RGB")
    out = BytesIO()
    image.save(out, format=fmt, exif=exif_with_location().tobytes(), **({"lossless": True} if fmt == "WEBP" else {}))
    data = out.getvalue()
    if fmt == "JPEG":
        # An XMP packet as phones write it, right after the start of image.
        payload = b"http://ns.adobe.com/xap/1.0/\x00" + XMP
        data = data[:2] + b"\xff\xe1" + struct.pack(">H", len(payload) + 2) + payload + data[2:]
    return data


def read(data):
    image = Image.open(BytesIO(data))
    image.load()
    return image


@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP"])
def test_photo_location_is_blanked_and_nothing_else_changes(fmt):
    original = photo(fmt)
    assert read(original).getexif().get_ifd(ExifTags.IFD.GPSInfo)

    buffer = BytesIO(original)
    assert strip_location(buffer) is True
    stripped = buffer.getvalue()

    assert len(stripped) == len(original)
    after = read(stripped)  # still a valid file (PNG chunk CRCs included)
    exif = after.getexif()
    assert exif.get_ifd(ExifTags.IFD.GPSInfo) == {}
    assert exif[ExifTags.Base.Orientation] == 6
    assert exif.get_ifd(ExifTags.IFD.Exif)[ExifTags.Base.DateTimeOriginal] == TAKEN
    assert ImageChops.difference(read(original).convert("RGB"), after.convert("RGB")).getbbox() is None


def test_jpeg_xmp_location_is_blanked_and_other_xmp_kept():
    buffer = BytesIO(photo("JPEG"))
    strip_location(buffer)
    stripped = buffer.getvalue()
    for value in (b"41,54.125N", b"12,27.220E", b"21/1"):
        assert value not in stripped
    assert b"<dc:title>Trastevere</dc:title>" in stripped


def test_a_photo_without_location_is_not_touched():
    out = BytesIO()
    Image.new("RGB", (8, 8), "teal").save(out, format="JPEG")
    original = out.getvalue()
    buffer = BytesIO(original)
    assert strip_location(buffer) is False
    assert buffer.getvalue() == original


def box(kind, payload):
    return struct.pack(">I", 8 + len(payload)) + kind + payload


def video_with_location():
    """A QuickTime layout with both kinds of location phones write."""
    xyz = box(b"\xa9xyz", struct.pack(">HH", 18, 0x15C7) + b"+41.9020+012.4540/")
    udta = box(b"udta", xyz)
    location_key = b"com.apple.quicktime.location.ISO6709"
    model_key = b"com.apple.quicktime.model"
    keys = box(b"keys", struct.pack(">II", 0, 2) + struct.pack(">I", 8 + len(model_key)) + b"mdta" + model_key
               + struct.pack(">I", 8 + len(location_key)) + b"mdta" + location_key)
    data_model = box(b"data", struct.pack(">II", 1, 0) + b"iPhone 15")
    data_location = box(b"data", struct.pack(">II", 1, 0) + b"+41.9020+012.4540+021.000/")
    ilst = box(b"ilst", box(struct.pack(">I", 1), data_model) + box(struct.pack(">I", 2), data_location))
    meta = box(b"meta", box(b"hdlr", bytes(25)) + keys + ilst)
    mvhd = box(b"mvhd", bytes(100))
    # ffmpeg and some Android phones: a plain `location` key, and 3GPP `loci`
    # with the coordinates as fixed-point numbers.
    plain_key = b"location"
    udta_meta = box(b"meta", bytes(4) + box(b"hdlr", bytes(25))
                    + box(b"keys", struct.pack(">II", 0, 1) + struct.pack(">I", 8 + len(plain_key)) + b"mdta" + plain_key)
                    + box(b"ilst", box(struct.pack(">I", 1), box(b"data", struct.pack(">II", 1, 0) + b"+48.8584+002.2945/"))))
    loci = box(b"loci", bytes(4) + b"\x15\xc7Home\x00\x00" + struct.pack(">iii", 0x0C7BAE14, 0x29E3D70A, 0) + b"earth\x00\x00")
    udta = box(b"udta", xyz + udta_meta + loci)
    moov = box(b"moov", mvhd + udta + meta)
    return box(b"ftyp", b"qt  \x00\x00\x00\x00qt  ") + box(b"mdat", bytes(64)) + moov


def test_video_location_is_blanked_and_other_metadata_kept():
    original = video_with_location()
    buffer = BytesIO(original)
    assert strip_location(buffer) is True
    stripped = buffer.getvalue()
    assert len(stripped) == len(original)
    assert b"+41.9020" not in stripped
    assert b"+48.8584" not in stripped
    assert struct.pack(">i", 0x29E3D70A) not in stripped
    assert b"iPhone 15" in stripped
    assert b"com.apple.quicktime.location.ISO6709" in stripped  # the key stays, its value does not


def test_the_video_in_a_motion_photo_loses_its_location():
    picture = photo("JPEG")
    original = picture + bytes(8) + b"MotionPhoto_Data" + video_with_location()
    buffer = BytesIO(original)
    assert strip_location(buffer) is True
    stripped = buffer.getvalue()
    assert len(stripped) == len(original)
    assert b"+41.9020" not in stripped
    assert b"41,54.125N" not in stripped
    assert b"iPhone 15" in stripped
    assert ImageChops.difference(Image.open(BytesIO(stripped)), Image.open(BytesIO(original))).getbbox() is None


@pytest.mark.django_db
def test_an_uploaded_original_is_stored_without_its_location(tmp_path):
    owner = User.objects.create_user(username="gps-owner", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Rome")
    original = photo("JPEG")

    with override_settings(MEDIA_ROOT=tmp_path):
        response = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/",
            {
                "file": SimpleUploadedFile("IMG_0412.jpg", original, content_type="image/jpeg"),
                "compression": "original",
                "captured_at": "2026-11-05T14:32:10+01:00",
            },
        )
        assert response.status_code == 201, response.content
        assert response.json()["captured_at"].startswith("2026-11-05T13:32:10")

        media = MediaAsset.objects.get(id=response.json()["id"])
        assert media.size_bytes == len(original)
        with media.file.open("rb") as stored:
            data = stored.read()
    exif = read(data).getexif()
    assert exif.get_ifd(ExifTags.IFD.GPSInfo) == {}
    assert exif.get_ifd(ExifTags.IFD.Exif)[ExifTags.Base.DateTimeOriginal] == TAKEN
    assert b"41,54.125N" not in data


@pytest.mark.django_db
def test_an_uploaded_video_is_stored_without_its_location(tmp_path):
    owner = User.objects.create_user(username="gps-video-owner", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Rome")
    original = video_with_location()

    with override_settings(MEDIA_ROOT=tmp_path):
        response = auth_client(owner).post(
            f"/api/v1/trips/{trip.id}/media/",
            {"file": SimpleUploadedFile("IMG_0413.mov", original, content_type="video/quicktime")},
        )
        assert response.status_code == 201, response.content
        media = MediaAsset.objects.get(id=response.json()["id"])
        with media.file.open("rb") as stored:
            data = stored.read()
    assert len(data) == len(original)
    assert b"+41.9020" not in data
