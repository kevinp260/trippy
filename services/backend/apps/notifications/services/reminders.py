"""Finding reminders that are due and handing them to kvn-notify.

This module decides *when*; kvn-notify (the notify_worker container) does the
sending, one delivery per device, with retries while the push service is
having a moment. A reminder counts as sent once it has been handed over for at
least one device; how each device fared is in the admin under Deliveries.

Claiming mirrors `apps/attachments/processing.py`: take one row under
`select_for_update(skip_locked=True)`, mark it, then do the rest outside the
lock. Two workers can run without either sending the same reminder twice, and
the hand-over carries a dedupe key, so a worker that dies between handing over
and marking the row cannot send it twice either.
"""

from __future__ import annotations

import logging
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from kvn_notify import notify
from kvn_notify.conf import notify_settings
from kvn_notify.models import Preference, PushSubscription

from apps.notifications.models import ItemReminder
from apps.notifications.notification_types import ITEM_REMINDER


logger = logging.getLogger(__name__)


def push_configured() -> bool:
    return bool(notify_settings.VAPID_PUBLIC_KEY and notify_settings.VAPID_PRIVATE_KEY)


def reminders_enabled_for(user) -> bool:
    """The master switch, kept as kvn-notify's preference for this type. No row
    means on, so nothing needs backfilling."""
    return not Preference.objects.filter(
        user=user, type=ITEM_REMINDER, channel="push", enabled=False
    ).exists()


def set_reminders_enabled(user, enabled: bool) -> None:
    from kvn_notify import set_preference

    set_preference(user, ITEM_REMINDER, "push", enabled)


def remove_retired_devices() -> int:
    """Forget devices the push service has said are gone for good.

    kvn-notify switches a device off when its push service answers 404 or 410
    (site data cleared, app uninstalled, permission revoked) and keeps the row.
    Trippy deletes it, as it always has: the Privacy Policy keeps subscriptions
    only until they are invalidated.
    """
    deleted, _ = PushSubscription.objects.filter(active=False).delete()
    return deleted


def build_payload(reminder: ItemReminder) -> dict:
    """What the notification says, and where tapping it goes.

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
            reminder.error = error or "No device to send it to."
        reminder.save(update_fields=("status", "sent_at", "error", "updated_at"))


def _hand_over(reminder: ItemReminder) -> int:
    """Queue the reminder for every device of its owner and mark the row, in one
    transaction: nothing is sent unless the row is marked too. Returns how many
    devices it was queued for."""
    with transaction.atomic():
        notifications = notify(
            reminder.user,
            ITEM_REMINDER,
            build_payload(reminder),
            # A moved reminder has a new send_at, so it is a new message.
            dedupe_key=f"item-reminder:{reminder.id}:{reminder.send_at.isoformat()}",
        )
        devices = sum(
            item.deliveries.filter(channel="push").count() for item in notifications
        )
        _finish(str(reminder.id), delivered=devices)
    return devices


def send_due_reminders() -> bool:
    """Hand over at most one due reminder. True when there was work to do.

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
        _hand_over(reminder)
    except Exception as exc:  # noqa: BLE001 - one bad reminder must not stop the loop
        logger.exception("Reminder %s failed to send", reminder_id)
        _finish(reminder_id, delivered=0, error=str(exc)[:500])
    return True
