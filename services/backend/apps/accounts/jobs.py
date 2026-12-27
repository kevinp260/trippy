"""The account worker: one queue-runner for five kinds of overdue chore.

`process_next_account_job()` returns True when it did something and False when
every queue is empty, the same contract `process_next_media()` and
`send_due_reminders()` use, so the management command is a third copy of the
same loop.

Claiming follows `apps/attachments/processing.py`, not the reminder worker: the
row is moved to PROCESSING inside the lock, stamped with `started_at`, and
counted against an attempts budget, so a worker that dies mid-deletion leaves a
row that another worker can re-claim once it goes stale. The reminder worker
leaves rows PENDING while it works, which is fine for a push that takes
milliseconds and wrong for this.
"""

import logging
from datetime import timedelta

from appville.models import Seen
from appville.sending import FORGET_USERS_AFTER
from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from .deletion import delete_account
from .export import build_archive
from .models import AccountDeletionRequest, AccountExport, PendingStorageObject
from .storage_cleanup import delete_storage_object


logger = logging.getLogger(__name__)


def _stale_before():
    return timezone.now() - timedelta(seconds=settings.ACCOUNT_JOB_STALE_SECONDS)


def _claim(queryset, *, order_by):
    """Take the next row of work, or None.

    The row is returned by id: it must not escape the lock as an object that
    later code might save stale fields from.
    """
    model = queryset.model
    with transaction.atomic():
        row = (
            queryset.select_for_update(skip_locked=True)
            .filter(
                Q(status=model.Status.PENDING)
                | Q(
                    status=model.Status.PROCESSING,
                    started_at__lt=_stale_before(),
                )
            )
            .order_by(order_by)
            .first()
        )
        if row is None:
            return None

        if row.attempts >= settings.ACCOUNT_JOB_MAX_ATTEMPTS:
            row.status = row.Status.FAILED
            row.started_at = None
            row.error = "Gave up after repeated failures."
            row.save(update_fields=("status", "started_at", "error", "updated_at"))
            logger.error("%s %s exhausted its attempts", type(row).__name__, row.pk)
            return str(row.pk)

        row.status = row.Status.PROCESSING
        row.started_at = timezone.now()
        row.attempts += 1
        row.error = ""
        row.save(
            update_fields=("status", "started_at", "attempts", "error", "updated_at")
        )
        return str(row.pk)


def _fail(model, row_id, message):
    with transaction.atomic():
        row = model.objects.select_for_update().filter(pk=row_id).first()
        if row is None or row.status != model.Status.PROCESSING:
            return
        row.status = model.Status.PENDING
        row.started_at = None
        row.error = message[:500]
        row.save(update_fields=("status", "started_at", "error", "updated_at"))


def run_due_deletion() -> bool:
    """Delete one account whose window has closed."""
    due = AccountDeletionRequest.objects.filter(scheduled_for__lte=timezone.now())
    request_id = _claim(due, order_by="scheduled_for")
    if request_id is None:
        return False

    request = (
        AccountDeletionRequest.objects.select_related("user")
        .filter(pk=request_id, status=AccountDeletionRequest.Status.PROCESSING)
        .first()
    )
    if request is None:
        return True

    try:
        # The request row cascades away with its user, so there is nothing left
        # to mark completed — the absence of the account is the record.
        delete_account(request.user)
    except Exception as exc:  # noqa: BLE001 - one bad account must not stop the loop
        logger.exception("Account deletion %s failed", request_id)
        _fail(AccountDeletionRequest, request_id, str(exc))
    return True


def run_pending_export() -> bool:
    """Build one archive."""
    export_id = _claim(AccountExport.objects.all(), order_by="created_at")
    if export_id is None:
        return False

    export = (
        AccountExport.objects.select_related("user")
        .filter(pk=export_id, status=AccountExport.Status.PROCESSING)
        .first()
    )
    if export is None:
        return True

    try:
        build_archive(export)
    except Exception as exc:  # noqa: BLE001
        logger.exception("Account export %s failed", export_id)
        _fail(AccountExport, export_id, str(exc))
        return True

    export.status = AccountExport.Status.READY
    export.started_at = None
    export.save(
        update_fields=("file", "size_bytes", "status", "started_at", "updated_at")
    )
    return True


def sweep_storage() -> bool:
    """Remove one queued object, or forget it once it is hopeless.

    Deleting a key that is already gone succeeds, so a retry after a partial
    failure is always safe.
    """
    from django.core.files.storage import default_storage

    with transaction.atomic():
        row = (
            PendingStorageObject.objects.select_for_update(skip_locked=True)
            .filter(Q(started_at__isnull=True) | Q(started_at__lt=_stale_before()))
            .order_by("created_at")
            .first()
        )
        if row is None:
            return False
        row.started_at = timezone.now()
        row.attempts += 1
        row.save(update_fields=("started_at", "attempts", "updated_at"))
        key = row.storage_key
        row_id = row.pk
        attempts = row.attempts

    try:
        delete_storage_object(default_storage, key)
    except Exception as exc:  # noqa: BLE001
        if attempts >= settings.ACCOUNT_JOB_MAX_ATTEMPTS:
            logger.error("Giving up on storage object %s", key)
            PendingStorageObject.objects.filter(pk=row_id).delete()
            return True
        PendingStorageObject.objects.filter(pk=row_id).update(
            started_at=None, last_error=str(exc)[:500]
        )
        return True

    PendingStorageObject.objects.filter(pk=row_id).delete()
    return True


def sweep_expired_exports() -> bool:
    """Drop one archive whose download window has passed."""
    export = (
        AccountExport.objects.filter(
            status=AccountExport.Status.READY,
            expires_at__lte=timezone.now(),
        )
        .order_by("expires_at")
        .first()
    )
    if export is None:
        return False

    # Deleting the row queues the file through the ordinary path.
    from .storage_cleanup import enqueue_file

    enqueue_file(export.file)
    export.delete()
    return True


def forget_active_users() -> bool:
    """Drop Appville's keyed hashes of who was active, an hour after the fact.

    Appville does this itself, but only while it is switched on. Turning it off
    would leave the last hour's rows behind, and the Privacy Policy (section 9)
    says that they go.
    """
    deleted, _ = Seen.objects.filter(
        at__lt=timezone.now() - FORGET_USERS_AFTER
    ).delete()
    return deleted > 0


def process_next_account_job() -> bool:
    """One unit of work from the highest-priority queue that has any."""
    return (
        run_due_deletion()
        or run_pending_export()
        or sweep_storage()
        or sweep_expired_exports()
        or forget_active_users()
    )
