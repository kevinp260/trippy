"""Who to notify, on which devices, and about what.

Note the name collision this app deliberately steps around: `TimelinePlan`
already has a `reminder` item *type* — an item that is itself a reminder, like
"renew your passport". An `ItemReminder` here is a notification *about* any
item, of any type. The two never appear in the same sentence in the UI, so both
can keep the word.
"""

from django.conf import settings
from django.db import models

from apps.common.models import UUIDTimeStampedModel


class PushSubscription(UUIDTimeStampedModel):
    """Legacy: devices now live in kvn-notify (`kvn_notify.PushSubscription`).

    Migration 0002 copied every row there. Nothing reads or writes this table
    any more; a later migration drops it once that has run in production.

    One browser on one device that has agreed to receive notifications.

    The endpoint is the address the push service gave that browser, and it is
    the identity: the same person on a phone and a laptop is two rows, and the
    same browser re-subscribing returns the same endpoint, so it updates rather
    than duplicating.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="push_subscriptions",
    )
    endpoint = models.URLField(max_length=500, unique=True)
    # The two keys from the browser's subscription, used to encrypt payloads so
    # the push service relays something it cannot read.
    p256dh = models.CharField(max_length=255)
    auth = models.CharField(max_length=255)
    user_agent = models.CharField(max_length=255, blank=True)
    last_seen_at = models.DateTimeField(blank=True, null=True)
    last_failed_at = models.DateTimeField(blank=True, null=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = [models.Index(fields=("user", "created_at"))]

    def __str__(self) -> str:
        return f"{self.user} - {self.user_agent or self.endpoint[:40]}"


class NotificationSetting(UUIDTimeStampedModel):
    """Legacy: the switch is now kvn-notify's preference for the reminder type.

    Migration 0002 copied every "off" there. Nothing reads or writes this table
    any more; a later migration drops it once that has run in production.

    The master switch.

    Off silences delivery without deleting a single reminder or subscription,
    so turning it back on restores exactly what was there. A user with no row
    is on, which is why nothing needs backfilling.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notification_setting",
    )
    reminders_enabled = models.BooleanField(default=True)

    def __str__(self) -> str:
        return f"{self.user} - {'on' if self.reminders_enabled else 'off'}"


class ItemReminder(UUIDTimeStampedModel):
    """One person's reminder about one timeline item.

    Personal, not shared: `unique_together` is (user, item), and delivery only
    ever reaches that user's own devices. An editor on someone else's trip can
    remind themselves about a flight without putting a notification on the
    owner's phone.

    `send_at` is an absolute instant, chosen deliberately. A preset like "two
    hours before you need to be there" resolves once, at the moment it is
    picked, and does not follow the item if it is later rescheduled — the item
    page surfaces that rather than the model tracking it.
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        SENT = "sent", "Sent"
        FAILED = "failed", "Failed"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="item_reminders",
    )
    item = models.ForeignKey(
        "timeline.TimelineItem",
        on_delete=models.CASCADE,
        related_name="reminders",
    )
    send_at = models.DateTimeField()
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
    )
    sent_at = models.DateTimeField(blank=True, null=True)
    error = models.TextField(blank=True)

    class Meta:
        ordering = ("send_at",)
        constraints = [
            models.UniqueConstraint(
                fields=("user", "item"),
                name="notifications_one_reminder_per_user_item",
            )
        ]
        indexes = [
            # The worker's only query: pending reminders that are due.
            models.Index(
                fields=("status", "send_at"),
                name="notifications_due_idx",
            )
        ]

    def __str__(self) -> str:
        return f"{self.user} - {self.item_id} at {self.send_at}"
