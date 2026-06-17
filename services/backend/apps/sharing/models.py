import uuid
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.common.models import UUIDTimeStampedModel


def default_share_link_expiry():
    return timezone.now() + timedelta(hours=24)


class TripMembership(UUIDTimeStampedModel):
    class Role(models.TextChoices):
        READER = "reader", "Reader"
        EDITOR = "editor", "Editor"

    trip = models.ForeignKey(
        "trips.Trip",
        on_delete=models.CASCADE,
        related_name="memberships",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="trip_memberships",
    )
    role = models.CharField(
        max_length=16,
        choices=Role.choices,
        default=Role.READER,
    )
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_trip_memberships",
    )

    class Meta:
        unique_together = ("trip", "user")
        ordering = ("created_at",)
        indexes = [
            models.Index(fields=("trip", "role")),
            models.Index(fields=("user", "role")),
        ]

    def __str__(self) -> str:
        return f"{self.user} on {self.trip} ({self.role})"


class TripShareLink(UUIDTimeStampedModel):
    trip = models.ForeignKey(
        "trips.Trip",
        on_delete=models.CASCADE,
        related_name="share_links",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_trip_share_links",
    )
    token = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    role = models.CharField(
        max_length=16,
        choices=TripMembership.Role.choices,
        default=TripMembership.Role.READER,
    )
    is_active = models.BooleanField(default=True)
    expires_at = models.DateTimeField(default=default_share_link_expiry)

    class Meta:
        ordering = ("-created_at",)
        indexes = [
            models.Index(fields=("trip", "is_active")),
            models.Index(fields=("trip", "expires_at")),
        ]

    def __str__(self) -> str:
        return f"Share link for {self.trip} ({self.role})"
