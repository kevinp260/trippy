"""Removing stored files after their database rows have gone.

Deleting a row and deleting its bytes cannot be one atomic step: object storage
has no transaction to join. So the row deletion enqueues the key and a worker
sweeps the queue afterwards, retrying until the object is gone.

That indirection also closes a leak. Only `MediaAsset` ever deleted its file;
`TimelineItemAttachment.file` and `Trip.cover_image` were orphaned on every
delete, which meant tickets and passport copies — the most sensitive things
here — outlived the trips they belonged to. All three now go the same way.
"""

import logging

from django.db import transaction

from .models import PendingStorageObject


logger = logging.getLogger(__name__)


def enqueue_file(field_file) -> None:
    """Queue a FileField's object for removal, if it has one.

    Queued on commit: a transaction that rolls back must not leave a job to
    delete a file whose row still exists.
    """
    name = getattr(field_file, "name", "") or ""
    if not name:
        return
    transaction.on_commit(lambda: PendingStorageObject.objects.create(storage_key=name))


def delete_storage_object(storage, name: str) -> None:
    """Delete one object, never raising.

    A storage outage must not abort the database work that called this, and the
    queue row is what remembers to try again.
    """
    if not name:
        return
    try:
        storage.delete(name)
    except Exception:
        logger.exception("Unable to delete storage object %s", name)
        raise
