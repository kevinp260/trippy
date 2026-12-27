import os

from django.conf import settings
from rest_framework import exceptions, serializers

from apps.accounts.storage import quota_state
from apps.trips.models import Place, TripPlace

from .images import make_copies, verify_uploaded_image
from .location import strip_location
from .models import MediaAsset, TimelineItemAttachment


ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/webp",
}
ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp"}
# What a file with this extension is recorded as, whatever the browser called it.
#
# The Content-Type on an upload is the browser's opinion, and it is often wrong:
# a file dragged from a network share, an `.m4v`, or anything the OS has no
# mapping for arrives as `application/octet-stream`, and some send nothing at
# all. Rejecting on that string turned working videos away. The extension picks
# the candidate; the bytes decide (see `validate_file`), and the sniff is what
# actually keeps a renamed executable out.
MEDIA_EXTENSION_TYPES = {
    ".jpg": ("image/jpeg", MediaAsset.MediaType.PHOTO),
    ".jpeg": ("image/jpeg", MediaAsset.MediaType.PHOTO),
    ".png": ("image/png", MediaAsset.MediaType.PHOTO),
    ".webp": ("image/webp", MediaAsset.MediaType.PHOTO),
    ".mp4": ("video/mp4", MediaAsset.MediaType.VIDEO),
    ".m4v": ("video/mp4", MediaAsset.MediaType.VIDEO),
    ".mov": ("video/quicktime", MediaAsset.MediaType.VIDEO),
    ".webm": ("video/webm", MediaAsset.MediaType.VIDEO),
}
MEDIA_EXTENSIONS = set(MEDIA_EXTENSION_TYPES)

# Kept for the content types the upload form advertises and anything importing
# it; resolution now goes through the extension table above.
MEDIA_CONTENT_TYPES = {
    content_type: media_type
    for content_type, media_type in MEDIA_EXTENSION_TYPES.values()
}

# Top-level atoms a QuickTime or ISO base-media file may open with.
#
# `ftyp` is the modern one and the only one previously accepted. Files written
# before that box was standardised — an older camera, some iPhone exports —
# begin with any of these instead, and `.mov` is on the extension list, so every
# one of them was being offered and then refused.
QUICKTIME_ATOMS = {b"ftyp", b"moov", b"mdat", b"wide", b"free", b"skip", b"pnot"}


def safe_upload_basename(value):
    return os.path.basename(str(value).replace("\\", "/"))


class StorageQuotaExceeded(exceptions.APIException):
    """A 409 carrying the numbers, not a sentence.

    The client renders the message — how much is used, which limit was hit, and
    whether deleting from this trip would even help — so the payload has to
    carry the parts rather than a pre-assembled string.
    """

    status_code = 409
    default_code = "storage_quota_exceeded"

    def __init__(self, rejection: dict):
        super().__init__(rejection)
        # DRF wraps every detail value in ErrorDetail, which is a str subclass,
        # so byte counts would reach the client as "1" rather than 1 and the
        # progress bar would be doing arithmetic on strings. The payload is
        # data, not messages, so it is assigned past that coercion.
        self.detail = rejection


class TimelineItemAttachmentSerializer(serializers.ModelSerializer):
    file = serializers.FileField(write_only=True)

    class Meta:
        model = TimelineItemAttachment
        fields = (
            "id",
            "timeline_item",
            "plan",
            "file",
            "original_filename",
            "content_type",
            "size_bytes",
            "attachment_type",
            "created_at",
        )
        read_only_fields = (
            "id",
            "timeline_item",
            "plan",
            "original_filename",
            "content_type",
            "size_bytes",
            "created_at",
        )

    def validate_file(self, value):
        ext = os.path.splitext(value.name)[1].lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise serializers.ValidationError("Unsupported file extension.")

        content_type = getattr(value, "content_type", "")
        if content_type not in ALLOWED_CONTENT_TYPES:
            raise serializers.ValidationError("Unsupported file content type.")

        if value.size > settings.MAX_UPLOAD_SIZE_BYTES:
            raise serializers.ValidationError(
                f"File exceeds the {settings.MAX_UPLOAD_SIZE_MB}MB upload limit."
            )

        return value

    def create(self, validated_data):
        upload = validated_data.pop("file")
        return TimelineItemAttachment.objects.create(
            file=upload,
            original_filename=upload.name,
            content_type=getattr(upload, "content_type", "application/octet-stream"),
            size_bytes=upload.size,
            **validated_data,
        )


MAX_POSTER_BYTES = 5 * 1024 * 1024


class PosterField(serializers.FileField):
    """A picture of a video, taken by the browser: the server cannot open one.

    Never stored as sent. What is kept is made from it, so it is a picture and
    carries nothing but one.
    """

    default_error_messages = {"not_a_picture": "This is not a picture of the video."}

    def to_internal_value(self, data):
        upload = super().to_internal_value(data)
        if upload.size > MAX_POSTER_BYTES:
            self.fail("not_a_picture")
        try:
            verify_uploaded_image(upload)
            return make_copies(upload, upload.size)["small"]
        except ValueError:
            self.fail("not_a_picture")


class PosterSerializer(serializers.Serializer):
    poster = PosterField()


class MediaAssetSerializer(serializers.ModelSerializer):
    file = serializers.FileField(write_only=True, required=False)
    copies = serializers.SerializerMethodField()
    copies_pending = serializers.SerializerMethodField()
    source_filename = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=False,
        max_length=255,
    )
    place = serializers.PrimaryKeyRelatedField(
        queryset=Place.objects.all(),
        allow_null=True,
        required=False,
    )
    place_name = serializers.CharField(source="place.name", read_only=True)
    # Deliberately the display name and not the username: this line exists so
    # collaborators can tell each other apart, and it is null on everything
    # uploaded before the field existed rather than guessed at from `owner`.
    uploaded_by_name = serializers.SerializerMethodField()
    download_url = serializers.SerializerMethodField()
    compression = serializers.ChoiceField(
        choices=MediaAsset.Compression.choices,
        default=MediaAsset.Compression.ORIGINAL,
    )

    class Meta:
        model = MediaAsset
        fields = (
            "id",
            "trip",
            "place",
            "place_name",
            "uploaded_by_name",
            "file",
            "source_filename",
            "title",
            "original_filename",
            "content_type",
            "media_type",
            "size_bytes",
            "width",
            "height",
            "duration_seconds",
            "captured_at",
            "processing_status",
            "processing_error",
            "processing_started_at",
            "processing_attempts",
            "compression",
            "download_url",
            "copies",
            "copies_pending",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "trip",
            "original_filename",
            "content_type",
            "media_type",
            "size_bytes",
            "width",
            "height",
            "duration_seconds",
            "processing_status",
            "processing_error",
            "processing_started_at",
            "processing_attempts",
            "download_url",
            "created_at",
            "updated_at",
        )

    def get_download_url(self, obj):
        return f"/api/v1/media/{obj.id}/download/"

    def get_copies(self, obj):
        """The smaller sizes `?size=` can ask for."""
        return [size for size in MediaAsset.COPY_SIZES if getattr(obj, f"{size}_file")]

    def get_copies_pending(self, obj):
        return (
            obj.media_type == MediaAsset.MediaType.PHOTO
            and obj.copies_made_at is None
            and obj.copies_attempts < settings.MEDIA_PROCESSING_MAX_ATTEMPTS
        )

    def get_uploaded_by_name(self, obj):
        uploader = obj.uploaded_by
        if uploader is None:
            return None
        return uploader.get_full_name().strip() or uploader.username

    def validate_file(self, value):
        if self.instance is not None:
            raise serializers.ValidationError(
                "Media files cannot be replaced. Upload a new media item instead."
            )
        extension = os.path.splitext(value.name)[1].lower()
        if extension not in MEDIA_EXTENSION_TYPES:
            raise serializers.ValidationError("Unsupported media file extension.")
        if value.size > settings.MAX_MEDIA_UPLOAD_SIZE_BYTES:
            raise serializers.ValidationError(
                f"File exceeds the {settings.MAX_MEDIA_UPLOAD_SIZE_MB}MB media upload limit."
            )

        # The extension decides what this claims to be, and the checks below
        # decide whether it is. The browser's Content-Type is not consulted: it
        # is a guess that is frequently `application/octet-stream`, and refusing
        # on it rejected videos that were perfectly valid.
        content_type, media_type = MEDIA_EXTENSION_TYPES[extension]
        metadata = {
            "media_type": media_type,
            "width": None,
            "height": None,
            "original_filename": safe_upload_basename(value.name),
            "content_type": content_type,
        }
        if media_type == MediaAsset.MediaType.PHOTO:
            try:
                width, height = verify_uploaded_image(value)
            except ValueError as exc:
                raise serializers.ValidationError(str(exc)) from exc
            # These were being computed and thrown away. The worker used to
            # backfill them; it no longer re-encodes, so this is the only
            # chance to record them.
            metadata["width"] = width
            metadata["height"] = height
        else:
            header = value.read(16)
            value.seek(0)
            # Matroska/WebM opens with the EBML magic; QuickTime and MP4 open
            # with a four-byte box length followed by an atom name. This is the
            # only place the bytes are inspected, so it is what stands between
            # the store and a renamed executable.
            is_webm = header.startswith(b"\x1aE\xdf\xa3")
            is_quicktime = len(header) >= 8 and header[4:8] in QUICKTIME_ATOMS
            if not (is_webm or is_quicktime):
                raise serializers.ValidationError(
                    "This does not look like a video file we can read."
                )

        value.seek(0)
        self._media_metadata = metadata
        return value

    def validate(self, attrs):
        if self.instance is None and "file" not in attrs:
            raise serializers.ValidationError({"file": ["A media file is required."]})
        if self.instance is not None and "source_filename" in attrs:
            raise serializers.ValidationError(
                {"source_filename": ["Original filename metadata cannot be changed."]}
            )
        trip = self.context.get("trip") or getattr(self.instance, "trip", None)
        place = attrs.get("place", getattr(self.instance, "place", None))
        if place is not None and (
            trip is None
            or place.owner_id != trip.owner_id
            or not TripPlace.objects.filter(trip=trip, place=place).exists()
        ):
            raise serializers.ValidationError(
                {"place": ["Choose a place saved to this trip."]}
            )

        upload = attrs.get("file")
        if upload is not None and trip is not None:
            # Advisory only: the view re-checks under a row lock, because two
            # uploads arriving together both read the same pre-upload total
            # here and both pass. This catches the ordinary case early and
            # cheaply, before the file is written anywhere.
            rejection = quota_state(trip).rejection_for(upload.size)
            if rejection is not None:
                raise StorageQuotaExceeded(rejection)
        return attrs

    def create(self, validated_data):
        upload = validated_data.pop("file")
        source_filename = validated_data.pop("source_filename", "")
        metadata = getattr(self, "_media_metadata", {})
        # Before anything is stored: a phone writes where a photo was taken
        # into the file, and an Original is stored as picked. Blanked in place,
        # so the size the quota checked is still the size stored.
        strip_location(upload.file)
        original_filename = safe_upload_basename(source_filename or upload.name)
        media_type = metadata.get("media_type")
        user = getattr(self.context.get("request"), "user", None)
        return MediaAsset.objects.create(
            uploaded_by=user if user is not None and user.is_authenticated else None,
            file=upload,
            original_filename=original_filename,
            content_type=metadata.get(
                "content_type",
                getattr(upload, "content_type", "application/octet-stream"),
            ),
            size_bytes=upload.size,
            media_type=media_type,
            width=metadata.get("width"),
            height=metadata.get("height"),
            # Ready on arrival. The browser produced exactly the bytes being
            # stored, so there is nothing left to do to them, and size_bytes is
            # final the moment the row exists — which is what lets the quota be
            # exact rather than an estimate that changes after processing.
            processing_status=MediaAsset.ProcessingStatus.READY,
            **validated_data,
        )
