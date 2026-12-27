import os

from django.conf import settings
from django.db import models
from django.db.models.signals import post_delete
from django.dispatch import receiver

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


def media_upload_to(instance, filename):
    ext = os.path.splitext(filename)[1].lower()
    return f"trips/{instance.trip_id}/media/{instance.id}{ext}"


def media_copy_upload_to(instance, filename):
    """Beside the file it was made from, under a name that says which it is."""
    return f"trips/{instance.trip_id}/media/{instance.id}-{filename}"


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


class MediaAsset(UUIDTimeStampedModel):
    """A photo or video on a trip, and the two people attached to it.

    `owner` is custody and it moves: `transfer_trip()` reassigns every asset on
    a shared trip when the trip changes hands, which is what stops a departing
    account taking the trip's memories with it. So it answers "whose storage
    allowance does this count against", not "who added this".

    `uploaded_by` answers the second question and never moves. It is nullable
    because it has to survive the uploader: media on a shared trip outlives the
    account that added it, and the Privacy Policy undertakes to remove that
    attribution when an account is deleted — SET_NULL is that undertaking, kept
    by the schema rather than by a step somebody has to remember to run. It is
    also null on everything uploaded before the field existed, which is honest:
    nobody recorded it at the time and `owner` is not the answer.
    """

    class MediaType(models.TextChoices):
        PHOTO = "photo", "Photo"
        VIDEO = "video", "Video"

    class Compression(models.TextChoices):
        """What the uploader chose to store.

        Recorded rather than inferred so the UI can say what a file is, and so
        a later "recompress this trip" tool can tell an untouched original from
        something already re-encoded and not stack generational loss.
        """

        ORIGINAL = "original", "Original"
        BALANCED = "balanced", "Balanced"
        SPACE_SAVER = "space_saver", "Space saver"

    class ProcessingStatus(models.TextChoices):
        PENDING = "pending", "Pending"
        PROCESSING = "processing", "Processing"
        READY = "ready", "Ready"
        FAILED = "failed", "Failed"

    COPY_SIZES = ("small", "screen")

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="media_assets",
    )
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_media",
        help_text="Who added this. Not the same as owner, which follows the trip.",
    )
    trip = models.ForeignKey(
        "trips.Trip",
        on_delete=models.CASCADE,
        related_name="media_assets",
    )
    place = models.ForeignKey(
        "trips.Place",
        on_delete=models.SET_NULL,
        related_name="media_assets",
        blank=True,
        null=True,
    )
    file = models.FileField(upload_to=media_upload_to, max_length=255)
    title = models.CharField(max_length=255, blank=True)
    original_filename = models.CharField(max_length=255)
    content_type = models.CharField(max_length=100)
    media_type = models.CharField(max_length=16, choices=MediaType.choices)
    size_bytes = models.PositiveBigIntegerField()
    width = models.PositiveIntegerField(blank=True, null=True)
    height = models.PositiveIntegerField(blank=True, null=True)
    duration_seconds = models.DecimalField(
        max_digits=10,
        decimal_places=3,
        blank=True,
        null=True,
    )
    captured_at = models.DateTimeField(blank=True, null=True)
    processing_status = models.CharField(
        max_length=16,
        choices=ProcessingStatus.choices,
        default=ProcessingStatus.PENDING,
    )
    processing_error = models.TextField(blank=True)
    processing_started_at = models.DateTimeField(blank=True, null=True)
    processing_attempts = models.PositiveSmallIntegerField(default=0)
    compression = models.CharField(
        max_length=16,
        choices=Compression.choices,
        default=Compression.ORIGINAL,
    )

    # Smaller copies for looking at, made from the file by the media worker. The
    # file itself is never replaced, and they do not count towards a storage
    # allowance: `size_bytes` is what somebody chose to keep.
    small_file = models.FileField(
        upload_to=media_copy_upload_to,
        max_length=255,
        blank=True,
        help_text="For a grid. A video's is a picture of its first moment.",
    )
    screen_file = models.FileField(
        upload_to=media_copy_upload_to,
        max_length=255,
        blank=True,
        help_text="Fills a phone. Empty when the file is hardly larger.",
    )
    # Null until the worker has been here, also on everything uploaded before
    # there were copies: that is the whole queue.
    copies_made_at = models.DateTimeField(blank=True, null=True)
    copies_started_at = models.DateTimeField(blank=True, null=True)
    copies_attempts = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ("-captured_at", "-created_at")
        indexes = [
            models.Index(
                fields=("trip", "captured_at"),
                name="attachments_media_trip_cap_idx",
            ),
            models.Index(
                fields=("trip", "place"),
                name="attachments_media_trip_pl_idx",
            ),
            models.Index(
                fields=("-created_at",),
                name="attachments_media_copies_idx",
                condition=models.Q(copies_made_at__isnull=True, media_type="photo"),
            ),
        ]

    def __str__(self):
        return self.title or self.original_filename

    def save(self, *args, **kwargs):
        """Videos arrive finished, because nothing processes them.

        `processing_status` defaults to PENDING, which is right for a photo
        waiting on the worker. The worker claims photos only, so a video left at
        PENDING is waiting for something that will never come, and the download
        view refuses it with `media_not_ready` for as long as it exists. The
        upload serializer already sets READY; this covers every other way a row
        gets made, the admin included.
        """
        if (
            self._state.adding
            and self.media_type != self.MediaType.PHOTO
            and self.processing_status == self.ProcessingStatus.PENDING
        ):
            self.processing_status = self.ProcessingStatus.READY
        super().save(*args, **kwargs)


@receiver(post_delete, sender=MediaAsset)
@receiver(post_delete, sender=TimelineItemAttachment)
def enqueue_stored_file(sender, instance, **kwargs):
    """Queue the file rather than delete it here.

    Deleting inline is fine for one row and hopeless for a cascade: an account
    deletion takes thousands of rows in one transaction, and a storage call per
    row inside it is both slow and unresumable. The queue survives a crash;
    an inline call does not.

    `TimelineItemAttachment` was not covered at all before this, so tickets and
    passport copies were left in storage after their trips were gone.
    """
    from apps.accounts.storage_cleanup import enqueue_file

    enqueue_file(instance.file)
    if isinstance(instance, MediaAsset):
        enqueue_file(instance.small_file)
        enqueue_file(instance.screen_file)
