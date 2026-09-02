"""Finishing photos that arrived before they could be marked ready.

Uploads used to be re-encoded here: the browser compressed to WebP, the server
opened the result and compressed it again. That was two lossy passes for no
gain, and it meant `size_bytes` changed after the row already existed, so a
storage quota could only ever be an estimate.

The browser now produces exactly the bytes that get stored, and the serializer
marks photos ready on arrival. What is left for this worker is the queue that
predates that change — rows still sitting in PENDING, and rows whose dimensions
were never recorded because the old pipeline filled them in at this step. It
reads them, records what it finds, and marks them ready without touching the
file.

The claim, retry and stale-recovery machinery is kept as-is. It is the hard
part, it is correct, and it is what any future background work on media
(video thumbnails, EXIF capture) should be built on.
"""

import logging
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from .images import read_image_dimensions
from .models import MediaAsset


logger = logging.getLogger(__name__)


def _delete_storage_object(storage, name: str) -> None:
    if not name:
        return
    try:
        storage.delete(name)
    except Exception:
        logger.exception("Unable to delete media storage object %s", name)


def _claim_next_photo() -> str | None:
    stale_before = timezone.now() - timedelta(
        seconds=settings.MEDIA_PROCESSING_STALE_SECONDS
    )
    with transaction.atomic():
        media = (
            MediaAsset.objects.select_for_update(skip_locked=True)
            .filter(media_type=MediaAsset.MediaType.PHOTO)
            .filter(
                Q(processing_status=MediaAsset.ProcessingStatus.PENDING)
                | Q(
                    processing_status=MediaAsset.ProcessingStatus.PROCESSING,
                    processing_started_at__lt=stale_before,
                )
            )
            .order_by("created_at")
            .first()
        )
        if media is None:
            return None

        if media.processing_attempts >= settings.MEDIA_PROCESSING_MAX_ATTEMPTS:
            storage = media.file.storage
            stored_name = media.file.name
            media.processing_status = MediaAsset.ProcessingStatus.FAILED
            media.processing_started_at = None
            media.processing_error = "Unable to process this image. Upload it again to retry."
            media.save(
                update_fields=(
                    "processing_status",
                    "processing_started_at",
                    "processing_error",
                    "updated_at",
                )
            )
            transaction.on_commit(
                lambda: _delete_storage_object(storage, stored_name)
            )
            return str(media.id)

        media.processing_status = MediaAsset.ProcessingStatus.PROCESSING
        media.processing_started_at = timezone.now()
        media.processing_attempts += 1
        media.processing_error = ""
        media.save(
            update_fields=(
                "processing_status",
                "processing_started_at",
                "processing_attempts",
                "processing_error",
                "updated_at",
            )
        )
        return str(media.id)


def _mark_processing_failure(media_id: str, *, permanent: bool) -> None:
    stored_name = ""
    storage = None
    with transaction.atomic():
        try:
            media = MediaAsset.objects.select_for_update().get(id=media_id)
        except MediaAsset.DoesNotExist:
            return
        if media.processing_status != MediaAsset.ProcessingStatus.PROCESSING:
            return

        should_fail = (
            permanent
            or media.processing_attempts >= settings.MEDIA_PROCESSING_MAX_ATTEMPTS
        )
        if should_fail:
            storage = media.file.storage
            stored_name = media.file.name
            media.processing_status = MediaAsset.ProcessingStatus.FAILED
            media.processing_error = "Unable to process this image. Upload it again to retry."
        else:
            media.processing_status = MediaAsset.ProcessingStatus.PENDING
            media.processing_error = ""
        media.processing_started_at = None
        media.save(
            update_fields=(
                "processing_status",
                "processing_started_at",
                "processing_error",
                "updated_at",
            )
        )

    if storage is not None and stored_name:
        _delete_storage_object(storage, stored_name)


def _finish_processing(media_id: str, dimensions: tuple[int, int] | None) -> None:
    """Mark the asset ready, recording anything that was missing.

    The file is never replaced, so there is no old storage object to clean up
    and `size_bytes` is re-read from storage only to correct rows the old
    pipeline left inconsistent.
    """
    with transaction.atomic():
        try:
            media = MediaAsset.objects.select_for_update().get(id=media_id)
        except MediaAsset.DoesNotExist:
            return
        if media.processing_status != MediaAsset.ProcessingStatus.PROCESSING:
            return

        if dimensions is not None:
            media.width, media.height = dimensions
        media.size_bytes = media.file.size
        media.processing_status = MediaAsset.ProcessingStatus.READY
        media.processing_started_at = None
        media.processing_error = ""
        media.save(
            update_fields=(
                "size_bytes",
                "width",
                "height",
                "processing_status",
                "processing_started_at",
                "processing_error",
                "updated_at",
            )
        )


def process_next_media() -> bool:
    media_id = _claim_next_photo()
    if media_id is None:
        return False

    try:
        media = MediaAsset.objects.get(id=media_id)
    except MediaAsset.DoesNotExist:
        return True

    if media.processing_status == MediaAsset.ProcessingStatus.FAILED:
        return True

    try:
        with media.file.open("rb") as stored_file:
            dimensions = read_image_dimensions(stored_file)
        _finish_processing(media_id, dimensions)
    except ValueError:
        logger.warning("Media %s contains an invalid image", media_id)
        _mark_processing_failure(media_id, permanent=True)
    except Exception:
        logger.exception("Media %s processing failed", media_id)
        _mark_processing_failure(media_id, permanent=False)
    return True
