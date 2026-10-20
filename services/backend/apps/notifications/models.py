"""Personal reminders about timeline items (devices and preferences are kvn-notify's).

Note the name collision this app deliberately steps around: `TimelinePlan`
already has a `reminder` item *type* — an item that is itself a reminder, like
"renew your passport". An `ItemReminder` here is a notification *about* any
item, of any type. The two never appear in the same sentence in the UI, so both
can keep the word.
"""

from django.conf import settings
from django.db import models

from apps.common.models import UUIDTimeStampedModel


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
