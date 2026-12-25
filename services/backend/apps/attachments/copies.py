"""The smaller copies of photos, and the queue that makes them.

A grid of photos used to load every file whole, because there was nothing
smaller to load: 100 MB for a day of originals. The worker reads each photo
once and stores up to two copies beside it. The file itself is only read.

The queue is the column `copies_made_at` being null, so photos from before this
existed are in it too, after whatever is new. It can stop at any point, start
again, or run twice, and ends the same.
"""

import logging
from datetime import timedelta
from uuid import uuid4

from django.conf import settings
from django.core.files.base import ContentFile
from django.db import DatabaseError, transaction
from django.db.models import F, Q
from django.utils import timezone

from apps.accounts.models import PendingStorageObject

from .images import make_copies
from .models import MediaAsset, media_copy_upload_to


logger = logging.getLogger(__name__)


def waiting_for_copies():
    """Photos the worker will still try."""
    return MediaAsset.objects.filter(
        media_type=MediaAsset.MediaType.PHOTO,
        processing_status=MediaAsset.ProcessingStatus.READY,
        copies_made_at__isnull=True,
        copies_attempts__lt=settings.MEDIA_PROCESSING_MAX_ATTEMPTS,
    )


def retry_copies() -> int:
    """Try again what was given up on, after the storage was away for example."""
    return MediaAsset.objects.filter(
        media_type=MediaAsset.MediaType.PHOTO,
        copies_made_at__isnull=True,
        copies_attempts__gte=settings.MEDIA_PROCESSING_MAX_ATTEMPTS,
    ).update(copies_attempts=0, copies_started_at=None)


def _claim() -> MediaAsset | None:
    stale_before = timezone.now() - timedelta(
        seconds=settings.MEDIA_PROCESSING_STALE_SECONDS
    )
    with transaction.atomic():
        media = (
            waiting_for_copies()
            .select_for_update(skip_locked=True)
            .filter(Q(copies_started_at__isnull=True) | Q(copies_started_at__lt=stale_before))
            .order_by("-created_at")
            .first()
        )
        if media is None:
            return None
        # `update`, so that `updated_at` stays: nothing has changed for anyone.
        MediaAsset.objects.filter(id=media.id).update(
            copies_started_at=timezone.now(), copies_attempts=F("copies_attempts") + 1
        )
    return media


def _discard(storage, names) -> None:
    """Files no row points at. Nothing else would ever delete them."""
    for name in names:
        try:
            # The queue deletes a stored file after its row and keeps trying.
            PendingStorageObject.objects.create(storage_key=name)
        except DatabaseError:
            storage.delete(name)


def store_copies(media: MediaAsset, copies: dict[str, bytes]) -> bool:
    """Write the copies, then point the row at them. False if it has gone."""
    storage = media.small_file.storage
    names: dict[str, str] = {}
    try:
        for size, content in copies.items():
            # A name of its own each time, so that clearing up after an attempt
            # that failed can never take the files of the next one.
            name = media_copy_upload_to(media, f"{size}-{uuid4().hex[:8]}.webp")
            names[f"{size}_file"] = name
            names[f"{size}_file"] = storage.save(name, ContentFile(content))
        # The row may have been deleted while the photo was being read, and its
        # delete could not know about files that were not on it yet.
        changed = MediaAsset.objects.filter(id=media.id).update(
            **names,
            copies_made_at=timezone.now(),
            copies_started_at=None,
            updated_at=timezone.now(),
        )
    except Exception:
        _discard(storage, names.values())
        raise
    if not changed:
        _discard(storage, names.values())
    return bool(changed)


def make_next_copies() -> bool:
    """Make the copies of one photo. False when there is nothing to do."""
    media = _claim()
    if media is None:
        return False
    try:
        with media.file.open("rb") as stored_file:
            copies = make_copies(stored_file, media.size_bytes)
        store_copies(media, copies)
    except ValueError:
        # It will not get better by being tried again. The photo is shown as it is.
        logger.warning("Media %s cannot be read, so it gets no smaller copies", media.id)
        MediaAsset.objects.filter(id=media.id).update(
            copies_attempts=settings.MEDIA_PROCESSING_MAX_ATTEMPTS
        )
    except Exception:
        logger.exception("Making smaller copies of media %s failed", media.id)
    return True
