from django.core.validators import MinValueValidator
from django.db import models

from apps.common.models import UUIDTimeStampedModel
from apps.timeline.services.transfer_labels import transfer_title_for

ITEM_TYPE_CHOICES = (
    ("flight", "Flight"),
    ("train", "Train"),
    ("bus", "Bus"),
    ("hotel", "Hotel"),
    ("event", "Event"),
    ("activity", "Activity"),
    ("restaurant", "Restaurant"),
    ("transport", "Transport"),
    ("reminder", "Reminder"),
    ("custom", "Custom"),
)

KNOWN_LOCATION_ITEM_TYPES = {"hotel", "event", "activity", "restaurant"}
ROUTE_ITEM_TYPES = {"flight", "train", "bus"}
UNKNOWN_TRANSFER_ITEM_TYPES = {"transport"}
TIMELINE_LOCATION_CATEGORIES = (
    "known_location",
    "route",
    "unknown_transfer",
    "non_location",
)


def timeline_location_category(item_type: str) -> str:
    if item_type in KNOWN_LOCATION_ITEM_TYPES:
        return "known_location"
    if item_type in ROUTE_ITEM_TYPES:
        return "route"
    if item_type in UNKNOWN_TRANSFER_ITEM_TYPES:
        return "unknown_transfer"
    return "non_location"


PAYMENT_STATUS_CHOICES = (
    ("unpaid", "Unpaid"),
    ("paid", "Paid"),
    ("partial", "Partial"),
    ("unknown", "Unknown"),
)

STATUS_CHOICES = (
    ("planned", "Planned"),
    ("booked", "Booked"),
    ("cancelled", "Cancelled"),
    ("completed", "Completed"),
)


class TimelinePlan(UUIDTimeStampedModel):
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
        related_name="timeline_plans",
    )
    type = models.CharField(max_length=32, choices=ItemType.choices)
    title_override = models.CharField(max_length=255, blank=True, null=True)
    description = models.TextField(blank=True, null=True)
    start_at = models.DateTimeField(blank=True, null=True)
    end_at = models.DateTimeField(blank=True, null=True)
    be_there_at = models.DateTimeField(blank=True, null=True)
    check_in_opens_at = models.DateTimeField(blank=True, null=True)
    check_in_until_at = models.DateTimeField(blank=True, null=True)
    check_out_by_at = models.DateTimeField(blank=True, null=True)
    timezone = models.CharField(max_length=64, blank=True, null=True)
    location_name = models.CharField(max_length=255, blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    maps_url = models.URLField(max_length=1000, blank=True, null=True)
    latitude = models.DecimalField(
        max_digits=9, decimal_places=7, blank=True, null=True
    )
    longitude = models.DecimalField(
        max_digits=10, decimal_places=7, blank=True, null=True
    )
    place = models.ForeignKey(
        "trips.Place",
        on_delete=models.SET_NULL,
        related_name="timeline_plans",
        blank=True,
        null=True,
    )
    origin_place = models.ForeignKey(
        "trips.Place",
        on_delete=models.SET_NULL,
        related_name="origin_timeline_plans",
        blank=True,
        null=True,
    )
    destination_place = models.ForeignKey(
        "trips.Place",
        on_delete=models.SET_NULL,
        related_name="destination_timeline_plans",
        blank=True,
        null=True,
    )
    origin_item = models.ForeignKey(
        "timeline.TimelineItem",
        on_delete=models.SET_NULL,
        related_name="originating_plans",
        blank=True,
        null=True,
    )
    destination_item = models.ForeignKey(
        "timeline.TimelineItem",
        on_delete=models.SET_NULL,
        related_name="destination_plans",
        blank=True,
        null=True,
    )
    origin_name = models.CharField(max_length=255, blank=True, null=True)
    destination_name = models.CharField(max_length=255, blank=True, null=True)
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
        ordering = ("manual_order", "created_at")

    @staticmethod
    def _place_route_label(place):
        if not place:
            return None
        return place.effective_locality_name or place.name

    def _leg_route_labels(self, origin_label, destination_label):
        """The route as the legs tell it: first leg's start to last leg's end.

        A travel plan keeps its endpoints on its legs, so without this a booked
        Tirana to Valencia flight was titled just "Flight" on its own page while
        its departure on the timeline read "Tirana to Valencia flight".
        Sorted here rather than in the query so a prefetched `legs` is used.
        """
        if not self.pk:
            return origin_label, destination_label
        legs = sorted(self.legs.all(), key=lambda leg: leg.sequence)
        if not legs:
            return origin_label, destination_label
        first, last = legs[0], legs[-1]
        return (
            origin_label
            or first.origin_name
            or self._place_route_label(first.origin_place),
            destination_label
            or last.destination_name
            or self._place_route_label(last.destination_place),
        )

    def _leg_turnaround_label(self, origin_label, destination_label):
        """Where a plan that ends where it began turns round, if it does.

        Booked as one plan, Tirana to Madrid and back would otherwise read
        "Tirana to Tirana flight". The turnaround is the first leg's far end.
        """
        if not origin_label or origin_label != destination_label or not self.pk:
            return None
        legs = sorted(self.legs.all(), key=lambda leg: leg.sequence)
        if len(legs) < 2:
            return None
        first = legs[0]
        return first.destination_name or self._place_route_label(first.destination_place)

    @property
    def generated_title(self) -> str:
        origin_label = self.origin_name or self._place_route_label(self.origin_place)
        destination_label = self.destination_name or self._place_route_label(
            self.destination_place
        )
        if self.type == self.ItemType.TRANSPORT:
            return transfer_title_for(self)
        if self.type in {self.ItemType.FLIGHT, self.ItemType.TRAIN, self.ItemType.BUS}:
            if not (origin_label and destination_label):
                origin_label, destination_label = self._leg_route_labels(
                    origin_label, destination_label
                )
                turnaround = self._leg_turnaround_label(origin_label, destination_label)
                if turnaround:
                    return f"{origin_label} to {turnaround} return {self.type}"
            if origin_label and destination_label:
                return f"{origin_label} to {destination_label} {self.type}"
        location_label = self.location_name or (self.place.name if self.place else None)
        if self.type == self.ItemType.HOTEL and location_label:
            return f"Stay at {location_label}"
        if self.type == self.ItemType.RESTAURANT and location_label:
            return f"Meal at {location_label}"
        if (
            self.type in {self.ItemType.EVENT, self.ItemType.ACTIVITY}
            and location_label
        ):
            return f"{self.get_type_display()} at {location_label}"
        if location_label:
            return location_label
        return self.get_type_display()

    @property
    def display_title(self) -> str:
        return self.title_override or self.generated_title

    def __str__(self) -> str:
        return self.display_title


class TravelLeg(UUIDTimeStampedModel):
    plan = models.ForeignKey(
        TimelinePlan,
        on_delete=models.CASCADE,
        related_name="legs",
    )
    sequence = models.PositiveIntegerField(default=0)
    origin_name = models.CharField(max_length=255, blank=True, null=True)
    destination_name = models.CharField(max_length=255, blank=True, null=True)
    origin_place = models.ForeignKey(
        "trips.Place",
        on_delete=models.SET_NULL,
        related_name="origin_travel_legs",
        blank=True,
        null=True,
    )
    destination_place = models.ForeignKey(
        "trips.Place",
        on_delete=models.SET_NULL,
        related_name="destination_travel_legs",
        blank=True,
        null=True,
    )
    depart_at = models.DateTimeField(blank=True, null=True)
    arrive_at = models.DateTimeField(blank=True, null=True)
    be_there_at = models.DateTimeField(blank=True, null=True)
    depart_location_name = models.CharField(max_length=255, blank=True, null=True)
    arrive_location_name = models.CharField(max_length=255, blank=True, null=True)
    maps_url = models.URLField(max_length=1000, blank=True, null=True)
    provider_name = models.CharField(max_length=255, blank=True, null=True)
    reference_code = models.CharField(max_length=128, blank=True, null=True)
    timezone = models.CharField(max_length=64, blank=True, null=True)

    class Meta:
        ordering = ("sequence", "created_at")

    def __str__(self) -> str:
        if self.origin_name and self.destination_name:
            return f"{self.origin_name} to {self.destination_name}"
        return f"Leg {self.sequence + 1}"


class TimelineItem(UUIDTimeStampedModel):
    ItemType = TimelinePlan.ItemType
    PaymentStatus = TimelinePlan.PaymentStatus
    Status = TimelinePlan.Status

    class OccurrenceKind(models.TextChoices):
        LEGACY = "legacy", "Legacy"
        PLACEHOLDER = "placeholder", "Placeholder"
        DEPARTURE = "departure", "Departure"
        ARRIVAL = "arrival", "Arrival"
        CHECK_IN = "check_in", "Check-in"
        CHECK_OUT = "check_out", "Check-out"
        EVENT = "event", "Event"
        TRANSFER = "transfer", "Transfer"
        REMINDER = "reminder", "Reminder"

    plan = models.ForeignKey(
        TimelinePlan,
        on_delete=models.CASCADE,
        related_name="timeline_items",
        blank=True,
        null=True,
    )
    occurrence_kind = models.CharField(
        max_length=32,
        choices=OccurrenceKind.choices,
        default=OccurrenceKind.LEGACY,
    )
    sequence = models.PositiveIntegerField(default=0)
    trip = models.ForeignKey(
        "trips.Trip",
        on_delete=models.CASCADE,
        related_name="timeline_items",
    )
    type = models.CharField(max_length=32, choices=ItemType.choices)
    title = models.CharField(max_length=255)
    title_override = models.CharField(max_length=255, blank=True, null=True)
    description = models.TextField(blank=True, null=True)
    start_at = models.DateTimeField(blank=True, null=True)
    end_at = models.DateTimeField(blank=True, null=True)
    be_there_at = models.DateTimeField(blank=True, null=True)
    timezone = models.CharField(max_length=64, blank=True, null=True)
    location_name = models.CharField(max_length=255, blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    maps_url = models.URLField(max_length=1000, blank=True, null=True)
    latitude = models.DecimalField(
        max_digits=9, decimal_places=7, blank=True, null=True
    )
    longitude = models.DecimalField(
        max_digits=10, decimal_places=7, blank=True, null=True
    )
    place = models.ForeignKey(
        "trips.Place",
        on_delete=models.SET_NULL,
        related_name="timeline_items",
        blank=True,
        null=True,
    )
    origin_place = models.ForeignKey(
        "trips.Place",
        on_delete=models.SET_NULL,
        related_name="origin_timeline_items",
        blank=True,
        null=True,
    )
    destination_place = models.ForeignKey(
        "trips.Place",
        on_delete=models.SET_NULL,
        related_name="destination_timeline_items",
        blank=True,
        null=True,
    )
    origin_item = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        related_name="originating_transfers",
        blank=True,
        null=True,
    )
    destination_item = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        related_name="destination_transfers",
        blank=True,
        null=True,
    )
    origin_name = models.CharField(max_length=255, blank=True, null=True)
    destination_name = models.CharField(max_length=255, blank=True, null=True)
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
        ordering = ("sequence", "created_at")

    @property
    def generated_title(self) -> str:
        item_type = self.get_type_display().lower()
        origin_label = self.origin_name or TimelinePlan._place_route_label(
            self.origin_place
        )
        destination_label = self.destination_name or TimelinePlan._place_route_label(
            self.destination_place
        )
        location_label = self.location_name or (self.place.name if self.place else None)
        if self.occurrence_kind == self.OccurrenceKind.ARRIVAL:
            target = destination_label or location_label
            return (
                f"Arrive in {target}"
                if target
                else f"{self.get_type_display()} arrival"
            )
        if self.occurrence_kind == self.OccurrenceKind.CHECK_IN:
            target = location_label or destination_label
            return f"Check in at {target}" if target else "Check in"
        if self.occurrence_kind == self.OccurrenceKind.CHECK_OUT:
            target = location_label or origin_label
            return f"Check out from {target}" if target else "Check out"
        if self.occurrence_kind == self.OccurrenceKind.TRANSFER:
            return transfer_title_for(self)
        if origin_label and destination_label:
            return f"{origin_label} to {destination_label} {item_type}"
        if location_label and self.type == self.ItemType.RESTAURANT:
            return f"Meal at {location_label}"
        if location_label and self.type in {
            self.ItemType.EVENT,
            self.ItemType.ACTIVITY,
        }:
            return f"{self.get_type_display()} at {location_label}"
        return self.title

    @property
    def display_title(self) -> str:
        if (
            self.plan_id
            and self.plan
            and self.plan.title_override
            and self.occurrence_kind
            in {
                self.OccurrenceKind.EVENT,
                self.OccurrenceKind.TRANSFER,
                self.OccurrenceKind.REMINDER,
            }
        ):
            return self.title_override or self.plan.title_override
        return self.title_override or self.generated_title


class TimelineOccurrencePlacement(UUIDTimeStampedModel):
    class Mode(models.TextChoices):
        AUTO = "auto", "Auto"
        PIN_AFTER = "pin_after", "Pin after"
        PIN_BEFORE = "pin_before", "Pin before"

    plan = models.ForeignKey(
        TimelinePlan,
        on_delete=models.CASCADE,
        related_name="placements",
    )
    occurrence_kind = models.CharField(
        max_length=32,
        choices=TimelineItem.OccurrenceKind.choices,
    )
    sequence = models.PositiveIntegerField(default=0)
    mode = models.CharField(
        max_length=16,
        choices=Mode.choices,
        default=Mode.AUTO,
    )
    anchor_item = models.ForeignKey(
        "timeline.TimelineItem",
        on_delete=models.SET_NULL,
        related_name="anchored_placements",
        blank=True,
        null=True,
    )

    class Meta:
        ordering = ("occurrence_kind", "sequence", "created_at")
        constraints = [
            models.UniqueConstraint(
                fields=("plan", "occurrence_kind", "sequence"),
                name="timeline_unique_occurrence_placement",
            )
        ]

    def __str__(self) -> str:
        return f"{self.plan_id}:{self.occurrence_kind}:{self.sequence} ({self.mode})"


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
        blank=True,
        null=True,
    )
    plan = models.ForeignKey(
        TimelinePlan,
        on_delete=models.CASCADE,
        related_name="links",
        blank=True,
        null=True,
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
