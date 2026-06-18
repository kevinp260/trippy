import os

from django.conf import settings
from django.db import models

from apps.common.models import UUIDTimeStampedModel


def attachment_upload_to(instance, filename):
    ext = os.path.splitext(filename)[1]
    if instance.timeline_item_id:
        return (
            f"trips/{instance.timeline_item.trip_id}/timeline/"
            f"{instance.timeline_item_id}/{instance.id}{ext}"
        )
    return (
        f"trips/{instance.plan.trip_id}/plans/"
        f"{instance.plan_id}/{instance.id}{ext}"
    )


class TimelineItemAttachment(UUIDTimeStampedModel):
    class AttachmentType(models.TextChoices):
        TICKET = "ticket", "Ticket"
        BOOKING = "booking", "Booking"
        PASSPORT_COPY = "passport_copy", "Passport copy"
        MAP = "map", "Map"
        OTHER = "other", "Other"

    timeline_item = models.ForeignKey(
        "timeline.TimelineItem",
        on_delete=models.CASCADE,
        related_name="attachments",
        blank=True,
        null=True,
    )
    plan = models.ForeignKey(
        "timeline.TimelinePlan",
        on_delete=models.CASCADE,
        related_name="attachments",
        blank=True,
        null=True,
    )
    file = models.FileField(upload_to=attachment_upload_to, max_length=255)
    original_filename = models.CharField(max_length=255)
    content_type = models.CharField(max_length=100)
    size_bytes = models.PositiveIntegerField()
    attachment_type = models.CharField(
        max_length=16,
        choices=AttachmentType.choices,
        default=AttachmentType.OTHER,
    )

    class Meta:
        ordering = ("-created_at",)

    @property
    def max_upload_size_bytes(self):
        return settings.MAX_UPLOAD_SIZE_BYTES
