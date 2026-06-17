from django.conf import settings
from django.db import models

from apps.common.models import UUIDTimeStampedModel


class Trip(UUIDTimeStampedModel):
    class Visibility(models.TextChoices):
        PRIVATE = "private", "Private"
        SHARED = "shared", "Shared"

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="trips",
    )
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, null=True)
    start_date = models.DateField(blank=True, null=True)
    end_date = models.DateField(blank=True, null=True)
    main_location = models.CharField(max_length=255, blank=True, null=True)
    timezone = models.CharField(
        max_length=64,
        default=settings.DEFAULT_TIMEZONE,
    )
    currency = models.CharField(
        max_length=3,
        default=settings.DEFAULT_CURRENCY,
    )
    cover_image = models.ImageField(upload_to="trip-covers/", blank=True, null=True)
    visibility = models.CharField(
        max_length=16,
        choices=Visibility.choices,
        default=Visibility.PRIVATE,
    )

    class Meta:
        ordering = ("start_date", "-created_at")
        indexes = [
            models.Index(fields=("owner", "start_date")),
            models.Index(fields=("owner", "created_at")),
        ]

    def __str__(self) -> str:
        return self.title
