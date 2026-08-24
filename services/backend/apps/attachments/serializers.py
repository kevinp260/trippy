import os

from django.conf import settings
from rest_framework import serializers

from apps.trips.models import Place, TripPlace

from .images import verify_uploaded_image
from .models import MediaAsset, TimelineItemAttachment


ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/webp",
}
ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp"}
MEDIA_CONTENT_TYPES = {
    "image/jpeg": MediaAsset.MediaType.PHOTO,
    "image/png": MediaAsset.MediaType.PHOTO,
    "image/webp": MediaAsset.MediaType.PHOTO,
    "video/mp4": MediaAsset.MediaType.VIDEO,
    "video/quicktime": MediaAsset.MediaType.VIDEO,
    "video/webm": MediaAsset.MediaType.VIDEO,
}
MEDIA_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".mp4", ".mov", ".webm"}


def safe_upload_basename(value):
    return os.path.basename(str(value).replace("\\", "/"))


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


class MediaAssetSerializer(serializers.ModelSerializer):
    file = serializers.FileField(write_only=True, required=False)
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
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = MediaAsset
        fields = (
            "id",
            "trip",
            "place",
            "place_name",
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
            "download_url",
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

    def validate_file(self, value):
        if self.instance is not None:
            raise serializers.ValidationError(
                "Media files cannot be replaced. Upload a new media item instead."
            )
        extension = os.path.splitext(value.name)[1].lower()
        content_type = getattr(value, "content_type", "")
        if extension not in MEDIA_EXTENSIONS:
            raise serializers.ValidationError("Unsupported media file extension.")
        if content_type not in MEDIA_CONTENT_TYPES:
            raise serializers.ValidationError("Unsupported media content type.")
        if value.size > settings.MAX_MEDIA_UPLOAD_SIZE_BYTES:
            raise serializers.ValidationError(
                f"File exceeds the {settings.MAX_MEDIA_UPLOAD_SIZE_MB}MB media upload limit."
            )

        media_type = MEDIA_CONTENT_TYPES[content_type]
        metadata = {
            "media_type": media_type,
            "width": None,
            "height": None,
            "original_filename": safe_upload_basename(value.name),
            "content_type": content_type,
        }
        if media_type == MediaAsset.MediaType.PHOTO:
            try:
                verify_uploaded_image(value)
            except ValueError as exc:
                raise serializers.ValidationError(str(exc)) from exc
        else:
            header = value.read(16)
            value.seek(0)
            is_webm = header.startswith(b"\x1aE\xdf\xa3")
            is_iso_video = len(header) >= 12 and header[4:8] == b"ftyp"
            if not (is_webm or is_iso_video):
                raise serializers.ValidationError("Video content is invalid.")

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
        return attrs

    def create(self, validated_data):
        upload = validated_data.pop("file")
        source_filename = validated_data.pop("source_filename", "")
        metadata = getattr(self, "_media_metadata", {})
        original_filename = safe_upload_basename(source_filename or upload.name)
        media_type = metadata.get("media_type")
        return MediaAsset.objects.create(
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
            processing_status=(
                MediaAsset.ProcessingStatus.PENDING
                if media_type == MediaAsset.MediaType.PHOTO
                else MediaAsset.ProcessingStatus.READY
            ),
            **validated_data,
        )
