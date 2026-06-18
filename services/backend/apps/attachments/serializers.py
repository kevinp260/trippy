import os

from django.conf import settings
from rest_framework import serializers

from .models import TimelineItemAttachment


ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/webp",
}
ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp"}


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
