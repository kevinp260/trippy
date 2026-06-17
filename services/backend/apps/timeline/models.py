from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

from apps.common.models import UUIDTimeStampedModel


class TimelineItem(UUIDTimeStampedModel):
    class ItemType(models.TextChoices):
        FLIGHT = "flight", "Flight"
        TRAIN = "train", "Train"
        BUS = "bus", "Bus"
        HOTEL = "hotel", "Hotel"
        EVENT = "event", "Event"
        ACTIVITY = "activity", "Activity"
        RESTAURANT = "restaurant", "Restaurant"
        TRANSPORT = "transport", "Transport"
        REMINDER = "reminder", "Reminder"
        CUSTOM = "custom", "Custom"

    class PaymentStatus(models.TextChoices):
        UNPAID = "unpaid", "Unpaid"
        PAID = "paid", "Paid"
        PARTIAL = "partial", "Partial"
        UNKNOWN = "unknown", "Unknown"

    class Status(models.TextChoices):
        PLANNED = "planned", "Planned"
        BOOKED = "booked", "Booked"
        CANCELLED = "cancelled", "Cancelled"
        COMPLETED = "completed", "Completed"

    trip = models.ForeignKey(
        "trips.Trip",
        on_delete=models.CASCADE,
        related_name="timeline_items",
    )
    type = models.CharField(max_length=32, choices=ItemType.choices)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, null=True)
    start_at = models.DateTimeField(blank=True, null=True)
    end_at = models.DateTimeField(blank=True, null=True)
    be_there_at = models.DateTimeField(blank=True, null=True)
    timezone = models.CharField(max_length=64, blank=True, null=True)
    location_name = models.CharField(max_length=255, blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    maps_url = models.URLField(max_length=1000, blank=True, null=True)
    provider_name = models.CharField(max_length=255, blank=True, null=True)
    reference_code = models.CharField(max_length=128, blank=True, null=True)
    cost_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        blank=True,
        null=True,
        validators=[MinValueValidator(0)],
    )
    cost_currency = models.CharField(max_length=3, blank=True, null=True)
    payment_status = models.CharField(
        max_length=16,
        choices=PaymentStatus.choices,
        default=PaymentStatus.UNKNOWN,
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PLANNED,
    )
    manual_order = models.IntegerField(default=0)

    class Meta:
        ordering = ("created_at",)

    def __str__(self) -> str:
        return self.title


class TimelineItemLink(UUIDTimeStampedModel):
    class LinkType(models.TextChoices):
        TICKET = "ticket", "Ticket"
        MAP = "map", "Map"
        APP_LINK = "app_link", "App link"
        BOOKING = "booking", "Booking"
        WEBSITE = "website", "Website"
        OTHER = "other", "Other"

    timeline_item = models.ForeignKey(
        TimelineItem,
        on_delete=models.CASCADE,
        related_name="links",
    )
    label = models.CharField(max_length=255)
    url = models.TextField()
    link_type = models.CharField(
        max_length=16,
        choices=LinkType.choices,
        default=LinkType.OTHER,
    )

    def __str__(self) -> str:
        return self.label


class ChecklistItem(UUIDTimeStampedModel):
    timeline_item = models.ForeignKey(
        TimelineItem,
        on_delete=models.CASCADE,
        related_name="checklist_items",
    )
    text = models.CharField(max_length=255)
    is_done = models.BooleanField(default=False)
    due_at = models.DateTimeField(blank=True, null=True)
    order = models.IntegerField(default=0)

    class Meta:
        ordering = ("order", "created_at")

    def __str__(self) -> str:
        return self.text
