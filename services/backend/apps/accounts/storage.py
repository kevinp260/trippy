"""Who is allowed how much storage, and how much of it is gone.

One resolver, read by the API, the admin and the tests, so there is a single
answer to "is this trip full" rather than three that can drift apart.

The rule that matters most: **a trip's allowance comes from its owner**, never
from whoever is uploading. Trips are shared, and an editor on someone else's
trip is spending the owner's storage — the owner is the one who paid for it,
the only one who can delete it, and the only one who can raise it. Resolving
against the uploader instead would let a free-tier editor be blocked on a paid
trip, and a paid editor quietly overfill a free one.
"""

from __future__ import annotations

from dataclasses import dataclass

from django.conf import settings
from django.db.models import Sum

from apps.attachments.models import MediaAsset
from apps.trips.models import Trip


def format_bytes(value: int | None) -> str:
    """Sizes a person can read, on the same 1024 base as the plan table."""
    if value is None:
        return "-"
    if value < 1024:
        return f"{int(value)} B"
    amount = value / 1024
    for unit in ("KB", "MB", "GB", "TB"):
        if amount < 1024 or unit == "TB":
            return f"{amount:.1f} {unit}" if amount < 10 else f"{round(amount)} {unit}"
        amount /= 1024
    return f"{amount:.1f} TB"


def plan_for_user(user):
    """The user's plan row, or None when they have never been given one."""
    if user is None or not getattr(user, "pk", None):
        return None
    return getattr(user, "storage_plan", None)


def plan_settings(plan_key: str) -> dict:
    """The settings entry for a plan, falling back to the default.

    A plan key that is no longer in settings — renamed, retired — resolves to
    the default rather than raising, so removing a plan from the table cannot
    take the API down for whoever was still on it.
    """
    return settings.STORAGE_PLANS.get(
        plan_key,
        settings.STORAGE_PLANS[settings.DEFAULT_STORAGE_PLAN],
    )


def plan_key_for_user(user) -> str:
    plan = plan_for_user(user)
    return plan.plan if plan else settings.DEFAULT_STORAGE_PLAN


def trip_allowance_bytes(trip: Trip) -> int:
    """How much this one trip may hold.

    Most specific wins: a per-trip override beats a per-user override, which
    beats the plan.
    """
    if trip.storage_override_bytes is not None:
        return trip.storage_override_bytes

    plan = plan_for_user(trip.owner)
    if plan and plan.per_trip_override_bytes is not None:
        return plan.per_trip_override_bytes

    return plan_settings(plan_key_for_user(trip.owner))["per_trip_bytes"]


def account_allowance_bytes(user) -> int:
    """The ceiling across every trip this user owns."""
    plan = plan_for_user(user)
    if plan and plan.account_override_bytes is not None:
        return plan.account_override_bytes

    return plan_settings(plan_key_for_user(user))["account_bytes"]


def trip_used_bytes(trip: Trip) -> int:
    total = MediaAsset.objects.filter(trip=trip).aggregate(total=Sum("size_bytes"))
    return total["total"] or 0


def account_used_bytes(user) -> int:
    """Bytes across the trips this user owns.

    Owned, not accessible: media on a trip someone shared with them counts
    against that trip owner's account, not this one's.
    """
    total = MediaAsset.objects.filter(trip__owner=user).aggregate(
        total=Sum("size_bytes")
    )
    return total["total"] or 0


@dataclass(frozen=True)
class QuotaState:
    plan: str
    trip_used_bytes: int
    trip_allowance_bytes: int
    account_used_bytes: int
    account_allowance_bytes: int

    @property
    def trip_remaining_bytes(self) -> int:
        return max(0, self.trip_allowance_bytes - self.trip_used_bytes)

    @property
    def account_remaining_bytes(self) -> int:
        return max(0, self.account_allowance_bytes - self.account_used_bytes)

    @property
    def remaining_bytes(self) -> int:
        """What an upload can actually use: the tighter of the two."""
        return min(self.trip_remaining_bytes, self.account_remaining_bytes)

    @property
    def is_over(self) -> bool:
        return (
            self.trip_used_bytes > self.trip_allowance_bytes
            or self.account_used_bytes > self.account_allowance_bytes
        )

    def rejection_for(self, upload_bytes: int) -> dict | None:
        """Why `upload_bytes` cannot be stored, or None when it can.

        Names which limit was hit. "You are out of space" is not actionable
        when the trip has room left and the account does not — the person needs
        to know that deleting from *this* trip will not help.
        """
        if upload_bytes <= self.trip_remaining_bytes and (
            upload_bytes <= self.account_remaining_bytes
        ):
            return None

        scope = "trip" if upload_bytes > self.trip_remaining_bytes else "account"
        used, allowance = (
            (self.trip_used_bytes, self.trip_allowance_bytes)
            if scope == "trip"
            else (self.account_used_bytes, self.account_allowance_bytes)
        )
        # `detail` is here so that any client — including the shared request
        # helper, which flattens error bodies into a sentence — says something
        # true without special-casing this response. The structured fields
        # below are what the memories page draws its bar from.
        where = "this trip" if scope == "trip" else "your account"
        return {
            "detail": (
                f"This file needs {format_bytes(upload_bytes)} but only "
                f"{format_bytes(max(0, allowance - used))} is left on {where}."
            ),
            "code": "storage_quota_exceeded",
            "scope": scope,
            "plan": self.plan,
            "used_bytes": used,
            "allowance_bytes": allowance,
            "remaining_bytes": max(0, allowance - used),
            "required_bytes": upload_bytes,
        }


def quota_state(trip: Trip) -> QuotaState:
    owner = trip.owner
    return QuotaState(
        plan=plan_key_for_user(owner),
        trip_used_bytes=trip_used_bytes(trip),
        trip_allowance_bytes=trip_allowance_bytes(trip),
        account_used_bytes=account_used_bytes(owner),
        account_allowance_bytes=account_allowance_bytes(owner),
    )
