import logging
from datetime import timedelta

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from .images import optimize_uploaded_image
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


def _finish_processing(media_id: str, source_upload, optimized) -> None:
    old_name = ""
    new_name = ""
    storage = None
    with transaction.atomic():
        try:
            media = MediaAsset.objects.select_for_update().get(id=media_id)
        except MediaAsset.DoesNotExist:
            return
        if media.processing_status != MediaAsset.ProcessingStatus.PROCESSING:
            return

        storage = media.file.storage
        old_name = media.file.name
        if optimized.file is not source_upload:
            media.file.save(optimized.file.name, optimized.file, save=False)
        new_name = media.file.name
        media.content_type = optimized.content_type
        media.size_bytes = media.file.size
        media.width = optimized.width
        media.height = optimized.height
        media.processing_status = MediaAsset.ProcessingStatus.READY
        media.processing_started_at = None
        media.processing_error = ""
        media.save(
            update_fields=(
                "file",
                "content_type",
                "size_bytes",
                "width",
                "height",
                "processing_status",
                "processing_started_at",
                "processing_error",
                "updated_at",
            )
        )

    if storage is not None and old_name and old_name != new_name:
        _delete_storage_object(storage, old_name)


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
            source_upload = SimpleUploadedFile(
                media.original_filename,
                stored_file.read(),
                content_type=media.content_type,
            )
        optimized = optimize_uploaded_image(
            source_upload,
            max_dimension=settings.MEDIA_IMAGE_MAX_DIMENSION,
            quality=settings.MEDIA_IMAGE_WEBP_QUALITY,
            method=settings.MEDIA_IMAGE_WEBP_METHOD,
        )
        _finish_processing(media_id, source_upload, optimized)
    except ValueError:
        logger.warning("Media %s contains an invalid image", media_id)
        _mark_processing_failure(media_id, permanent=True)
    except Exception:
        logger.exception("Media %s processing failed", media_id)
        _mark_processing_failure(media_id, permanent=False)
    return True
