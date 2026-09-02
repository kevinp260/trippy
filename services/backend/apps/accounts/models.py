from django.conf import settings
from django.db import models

from apps.common.models import UUIDTimeStampedModel


def storage_plan_choices():
    return [(key, plan["label"]) for key, plan in settings.STORAGE_PLANS.items()]


class UserPlan(UUIDTimeStampedModel):
    """What a person is entitled to, and eventually what they pay for.

    A separate model rather than a field on Trip for two reasons. The project
    uses Django's stock `auth.User`, so there is nowhere on the user to put it;
    and this is where billing will land — a customer id, a period end, a
    cancellation date — none of which belong on a trip.

    A user without a row here is on the default plan. That keeps every existing
    account working without a backfill, and means deleting a row is a safe way
    to reset someone rather than a way to break them.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="storage_plan",
    )
    plan = models.CharField(
        max_length=32,
        choices=storage_plan_choices,
        default=settings.DEFAULT_STORAGE_PLAN,
    )
    per_trip_override_bytes = models.PositiveBigIntegerField(
        blank=True,
        null=True,
        help_text=(
            "Overrides the plan's per-trip allowance for every trip this user "
            "owns. Leave empty to use the plan."
        ),
    )
    account_override_bytes = models.PositiveBigIntegerField(
        blank=True,
        null=True,
        help_text=(
            "Overrides the plan's total allowance across all trips this user "
            "owns. Leave empty to use the plan."
        ),
    )
    note = models.TextField(
        blank=True,
        help_text="Why this plan was assigned. For your own reference.",
    )

    class Meta:
        ordering = ("-created_at",)

    def __str__(self) -> str:
        return f"{self.user} - {self.plan}"
