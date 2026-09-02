"""Finding reminders that are due and getting them to the right devices.

Claiming mirrors `apps/attachments/processing.py`: take one row under
`select_for_update(skip_locked=True)`, mark it, then do the slow part outside
the lock. Two workers can run without either sending the same reminder twice,
and a worker that dies mid-send leaves a row that is visibly failed rather than
silently lost.
"""

from __future__ import annotations

import logging
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.notifications.models import ItemReminder
from apps.notifications.services.push import push_configured, send_to_user


logger = logging.getLogger(__name__)


def reminders_enabled_for(user) -> bool:
    """The master switch. No row means on, so nothing needs backfilling."""
    setting = getattr(user, "notification_setting", None)
    return setting.reminders_enabled if setting else True


def build_payload(reminder: ItemReminder) -> dict:
    """What the service worker receives.

    The URL is the item itself, so tapping the notification lands on the thing
    it is about rather than the home page.
    """
    item = reminder.item
    title = item.display_title or "Trippy reminder"
    where = item.location_name or item.address or ""
    return {
        "title": title,
        "body": where and f"Coming up at {where}." or "Coming up on your trip.",
        "url": f"/trips/{item.trip_id}/timeline/{item.id}",
        "tag": f"reminder-{reminder.id}",
    }


def _claim_next_due() -> str | None:
    """Take the next pending reminder that is due, or None.

    Anything due longer ago than the lateness window is failed rather than
    sent. A worker that was down overnight coming back and firing a night's
    worth of notifications about flights that already left is worse than
    silence.
    """
    now = timezone.now()
    stale_before = now - timedelta(seconds=settings.REMINDER_MAX_LATENESS_SECONDS)

    with transaction.atomic():
        reminder = (
            ItemReminder.objects.select_for_update(skip_locked=True)
            .filter(status=ItemReminder.Status.PENDING, send_at__lte=now)
            .order_by("send_at")
            .first()
        )
        if reminder is None:
            return None

        if reminder.send_at < stale_before:
            reminder.status = ItemReminder.Status.FAILED
            reminder.error = "Missed its window; not delivered late."
            reminder.save(update_fields=("status", "error", "updated_at"))
            logger.info("Reminder %s was too late to send", reminder.pk)
            return str(reminder.id)

        return str(reminder.id)


def _finish(reminder_id: str, *, delivered: int, error: str = "") -> None:
    with transaction.atomic():
        try:
            reminder = ItemReminder.objects.select_for_update().get(id=reminder_id)
        except ItemReminder.DoesNotExist:
            return
        if reminder.status != ItemReminder.Status.PENDING:
            return

        if delivered:
            reminder.status = ItemReminder.Status.SENT
            reminder.sent_at = timezone.now()
            reminder.error = ""
        else:
            reminder.status = ItemReminder.Status.FAILED
            reminder.error = error or "No device accepted the notification."
        reminder.save(update_fields=("status", "sent_at", "error", "updated_at"))


def send_due_reminders() -> bool:
    """Send at most one due reminder. True when there was work to do.

    One per call, like `process_next_media`, so the command loop stays the
    thing that decides pacing.
    """
    reminder_id = _claim_next_due()
    if reminder_id is None:
        return False

    reminder = (
        ItemReminder.objects.select_related("item", "user")
        .filter(id=reminder_id, status=ItemReminder.Status.PENDING)
        .first()
    )
    if reminder is None:
        # Already resolved — failed as stale, or another worker took it.
        return True

    if not reminders_enabled_for(reminder.user):
        # Silenced, not cancelled: the row is marked so it does not sit due
        # forever, but nothing the person set has been deleted.
        _finish(reminder_id, delivered=0, error="Notifications are turned off.")
        return True

    if not push_configured():
        _finish(reminder_id, delivered=0, error="Push is not configured on this server.")
        return True

    try:
        delivered = send_to_user(reminder.user, build_payload(reminder))
    except Exception as exc:  # noqa: BLE001 - one bad reminder must not stop the loop
        logger.exception("Reminder %s failed to send", reminder_id)
        _finish(reminder_id, delivered=0, error=str(exc)[:500])
        return True

    _finish(reminder_id, delivered=delivered)
    return True
