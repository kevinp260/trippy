from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q
from django.db.models.signals import post_delete
from django.dispatch import receiver

from apps.common.models import UUIDTimeStampedModel

from .services.timezones import timezone_for_coordinates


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
    # One of the trip's own memories, picked by somebody who may edit it. Empty
    # means nobody has, and deleting the photo makes it empty again.
    cover_media = models.ForeignKey(
        "attachments.MediaAsset",
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name="+",
    )
    visibility = models.CharField(
        max_length=16,
        choices=Visibility.choices,
        default=Visibility.PRIVATE,
    )
    storage_override_bytes = models.PositiveBigIntegerField(
        blank=True,
        null=True,
        help_text=(
            "Storage allowance for this trip alone. Leave empty to use the "
            "owner's plan."
        ),
    )

    class Meta:
        ordering = ("start_date", "-created_at")
        indexes = [
            models.Index(fields=("owner", "start_date")),
            models.Index(fields=("owner", "created_at")),
        ]

    def __str__(self) -> str:
        return self.title


COORDINATE_VALIDATORS = {
    "latitude": [MinValueValidator(-90), MaxValueValidator(90)],
    "longitude": [MinValueValidator(-180), MaxValueValidator(180)],
}


class Place(UUIDTimeStampedModel):
    class Provider(models.TextChoices):
        CUSTOM = "custom", "Custom"
        GOOGLE = "google", "Google"

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="places",
    )
    name = models.CharField(max_length=255)
    address = models.TextField(blank=True, null=True)
    locality_name = models.CharField(max_length=255, blank=True, null=True)
    country_code = models.CharField(max_length=2, blank=True)
    latitude = models.DecimalField(
        max_digits=9,
        decimal_places=7,
        blank=True,
        null=True,
        validators=COORDINATE_VALIDATORS["latitude"],
    )
    longitude = models.DecimalField(
        max_digits=10,
        decimal_places=7,
        blank=True,
        null=True,
        validators=COORDINATE_VALIDATORS["longitude"],
    )
    provider = models.CharField(
        max_length=32,
        choices=Provider.choices,
        default=Provider.CUSTOM,
    )
    # Derived from the coordinates on save, never entered by hand. Blank when
    # the point has no civil timezone (mid-ocean) or no coordinates yet.
    timezone = models.CharField(max_length=64, blank=True)
    provider_place_id = models.CharField(max_length=255, blank=True)
    provider_formatted_address = models.TextField(blank=True, null=True)
    provider_locality_name = models.CharField(max_length=255, blank=True, null=True)
    provider_country_code = models.CharField(max_length=2, blank=True)
    provider_latitude = models.DecimalField(
        max_digits=9,
        decimal_places=7,
        blank=True,
        null=True,
        validators=COORDINATE_VALIDATORS["latitude"],
    )
    provider_longitude = models.DecimalField(
        max_digits=10,
        decimal_places=7,
        blank=True,
        null=True,
        validators=COORDINATE_VALIDATORS["longitude"],
    )
    provider_types = models.JSONField(default=list, blank=True)
    provider_refreshed_at = models.DateTimeField(blank=True, null=True)

    class Meta:
        ordering = ("name", "created_at")
        indexes = [
            models.Index(fields=("owner", "name"), name="trips_place_owner_name_idx")
        ]
        constraints = [
            models.UniqueConstraint(
                fields=("owner", "provider", "provider_place_id"),
                condition=~Q(provider_place_id=""),
                name="unique_owner_provider_place",
            )
        ]

    @property
    def effective_address(self):
        return self.address or self.provider_formatted_address

    @property
    def effective_locality_name(self):
        return self.locality_name or self.provider_locality_name

    @property
    def effective_country_code(self):
        return self.country_code or self.provider_country_code

    @property
    def effective_latitude(self):
        return self.latitude if self.latitude is not None else self.provider_latitude

    @property
    def effective_longitude(self):
        return self.longitude if self.longitude is not None else self.provider_longitude

    @property
    def effective_timezone(self):
        return self.timezone or None

    def save(self, *args, **kwargs):
        """Keeps the timezone in step with the coordinates.

        Derived here rather than in a serializer so every path that moves a
        place — the API, the admin, a data migration — ends up with the same
        answer. Recomputed only when the point actually changes, or when the
        place has no zone to keep, since the lookup is the one slow part of
        saving a place. The second case is what fills in places that predate
        the field, and it reads the value being written rather than the one on
        disk so that clearing the zone asks for a fresh answer.
        """
        latitude = self.effective_latitude
        longitude = self.effective_longitude
        if latitude is None or longitude is None:
            self.timezone = ""
        else:
            previous = None
            if self.pk:
                previous = (
                    Place.objects.filter(pk=self.pk)
                    .values("latitude", "longitude", "provider_latitude", "provider_longitude", "timezone")
                    .first()
                )
            moved = previous is None or (
                previous["latitude"] != self.latitude
                or previous["longitude"] != self.longitude
                or previous["provider_latitude"] != self.provider_latitude
                or previous["provider_longitude"] != self.provider_longitude
            )
            if moved or not self.timezone:
                self.timezone = timezone_for_coordinates(latitude, longitude) or ""

        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class TripPlace(UUIDTimeStampedModel):
    class Category(models.TextChoices):
        CITY = "city", "City"
        AIRPORT = "airport", "Airport"
        STATION = "station", "Station"
        HOTEL = "hotel", "Hotel"
        VENUE = "venue", "Venue"
        RESTAURANT = "restaurant", "Restaurant"
        ACTIVITY = "activity", "Activity"
        OTHER = "other", "Other"

    trip = models.ForeignKey(
        Trip,
        on_delete=models.CASCADE,
        related_name="trip_places",
    )
    place = models.ForeignKey(
        Place,
        on_delete=models.CASCADE,
        related_name="trip_associations",
    )
    label = models.CharField(max_length=255, blank=True)
    notes = models.TextField(blank=True, null=True)
    category = models.CharField(
        max_length=32,
        choices=Category.choices,
        default=Category.OTHER,
    )
    sequence = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ("sequence", "created_at")
        constraints = [
            models.UniqueConstraint(
                fields=("trip", "place"),
                name="unique_trip_place",
            )
        ]
        indexes = [
            models.Index(
                fields=("trip", "sequence"), name="trips_tripplace_trip_seq_idx"
            )
        ]

    def __str__(self) -> str:
        return self.label or self.place.name


class TripDestination(UUIDTimeStampedModel):
    class Source(models.TextChoices):
        MANUAL = "manual", "Manual"
        PLACE = "place", "Place"
        CONFIRMED_LEGACY = "confirmed_legacy", "Confirmed legacy location"

    trip = models.ForeignKey(
        Trip,
        on_delete=models.CASCADE,
        related_name="destinations",
    )
    place = models.ForeignKey(
        Place,
        on_delete=models.SET_NULL,
        related_name="trip_destinations",
        blank=True,
        null=True,
    )
    label = models.CharField(max_length=255)
    country_code = models.CharField(max_length=2, blank=True)
    latitude = models.DecimalField(
        max_digits=9,
        decimal_places=7,
        blank=True,
        null=True,
        validators=COORDINATE_VALIDATORS["latitude"],
    )
    longitude = models.DecimalField(
        max_digits=10,
        decimal_places=7,
        blank=True,
        null=True,
        validators=COORDINATE_VALIDATORS["longitude"],
    )
    sequence = models.PositiveIntegerField(default=0)
    source = models.CharField(
        max_length=32,
        choices=Source.choices,
        default=Source.MANUAL,
    )

    class Meta:
        ordering = ("sequence", "created_at")
        indexes = [
            models.Index(
                fields=("trip", "sequence"), name="trips_dest_trip_seq_idx"
            )
        ]

    @property
    def effective_latitude(self):
        if self.latitude is not None:
            return self.latitude
        return self.place.effective_latitude if self.place_id else None

    @property
    def effective_longitude(self):
        if self.longitude is not None:
            return self.longitude
        return self.place.effective_longitude if self.place_id else None

    def __str__(self) -> str:
        return self.label


@receiver(post_delete, sender=Trip)
def enqueue_cover_image(sender, instance, **kwargs):
    """Cover images were orphaned in storage on every trip delete."""
    from apps.accounts.storage_cleanup import enqueue_file

    enqueue_file(instance.cover_image)
