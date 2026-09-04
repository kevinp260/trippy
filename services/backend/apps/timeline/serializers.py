from urllib.parse import urlparse

from django.db import transaction
from rest_framework import serializers
from rest_framework.fields import empty

from apps.attachments.models import TimelineItemAttachment
from apps.common.fields import CoordinateDecimalField
from apps.sharing.services import trip_role_for_user
from apps.trips.models import Place, TripPlace
from apps.trips.services.places import resolve_and_attach_trip_place

from .models import (
    ChecklistItem,
    TimelineItem,
    TimelineItemLink,
    TimelineOccurrencePlacement,
    TimelinePlan,
    TravelLeg,
    timeline_location_category,
)
from .services.maps import (
    build_google_maps_directions_url,
    build_transfer_directions_url,
    parse_maps_url_coordinates,
)
from .services.placement import (
    PLACEMENT_SUPPORTED_OCCURRENCES,
    display_anchor_for_item,
    placement_for_item,
    placement_is_active,
    placement_note,
)
from .services.plan_sync import sync_plan_occurrences


class TimelineItemLinkSerializer(serializers.ModelSerializer):
    class Meta:
        model = TimelineItemLink
        fields = (
            "id",
            "timeline_item",
            "plan",
            "label",
            "url",
            "link_type",
            "created_at",
        )
        read_only_fields = ("id", "created_at")

    def validate_url(self, value):
        parsed = urlparse(value)
        if not parsed.scheme:
            raise serializers.ValidationError("Link URLs must include a scheme.")
        if parsed.scheme in {"http", "https"} and not parsed.netloc:
            raise serializers.ValidationError("HTTP links must include a host.")
        return value


class ChecklistItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChecklistItem
        fields = (
            "id",
            "text",
            "is_done",
            "due_at",
            "order",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")


class TimelineAttachmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = TimelineItemAttachment
        fields = (
            "id",
            "original_filename",
            "content_type",
            "size_bytes",
            "attachment_type",
            "created_at",
        )
        read_only_fields = fields


class InlinePlaceInputSerializer(serializers.ModelSerializer):
    latitude = CoordinateDecimalField(
        coordinate_type="latitude", required=False, allow_null=True
    )
    longitude = CoordinateDecimalField(
        coordinate_type="longitude", required=False, allow_null=True
    )
    provider_latitude = CoordinateDecimalField(
        coordinate_type="latitude", required=False, allow_null=True
    )
    provider_longitude = CoordinateDecimalField(
        coordinate_type="longitude", required=False, allow_null=True
    )

    class Meta:
        model = Place
        fields = (
            "name",
            "address",
            "locality_name",
            "country_code",
            "latitude",
            "longitude",
            "provider",
            "provider_place_id",
            "provider_formatted_address",
            "provider_locality_name",
            "provider_country_code",
            "provider_latitude",
            "provider_longitude",
            "provider_types",
        )

    def validate(self, attrs):
        for latitude_field, longitude_field in (
            ("latitude", "longitude"),
            ("provider_latitude", "provider_longitude"),
        ):
            if (attrs.get(latitude_field) is None) != (
                attrs.get(longitude_field) is None
            ):
                raise serializers.ValidationError(
                    {longitude_field: ["Latitude and longitude must be supplied together."]}
                )
        provider = attrs.get("provider", Place.Provider.CUSTOM)
        provider_place_id = attrs.get("provider_place_id", "")
        if provider == Place.Provider.GOOGLE and not provider_place_id:
            raise serializers.ValidationError(
                {"provider_place_id": ["Google places require a provider place ID."]}
            )
        if provider == Place.Provider.CUSTOM and provider_place_id:
            raise serializers.ValidationError(
                {"provider_place_id": ["Custom places cannot use a provider place ID."]}
            )
        return attrs


class PlaceReferenceSerializer(serializers.Serializer):
    place_id = serializers.UUIDField(required=False)
    place_input = InlinePlaceInputSerializer(required=False)
    category = serializers.ChoiceField(
        choices=TripPlace.Category.choices,
        default=TripPlace.Category.OTHER,
    )
    label = serializers.CharField(required=False, allow_blank=True, max_length=255)

    def validate(self, attrs):
        has_id = "place_id" in attrs
        has_input = "place_input" in attrs
        if has_id == has_input:
            raise serializers.ValidationError(
                "Supply exactly one of place_id or place_input."
            )
        return attrs


class TimelineItemReadSerializer(serializers.ModelSerializer):
    trip_title = serializers.CharField(source="trip.title", read_only=True)
    trip_timezone = serializers.CharField(source="trip.timezone", read_only=True)
    plan_title = serializers.CharField(
        source="plan.display_title", read_only=True, allow_null=True
    )
    display_title = serializers.CharField(read_only=True)
    links = TimelineItemLinkSerializer(many=True, read_only=True)
    checklist_items = ChecklistItemSerializer(many=True, read_only=True)
    attachments = TimelineAttachmentSerializer(many=True, read_only=True)
    plan_links = TimelineItemLinkSerializer(
        source="plan.links", many=True, read_only=True
    )
    plan_attachments = TimelineAttachmentSerializer(
        source="plan.attachments", many=True, read_only=True
    )
    links_count = serializers.SerializerMethodField()
    attachments_count = serializers.SerializerMethodField()
    checklist_open_count = serializers.SerializerMethodField()
    trip_access_role = serializers.SerializerMethodField()
    primary_ticket_url = serializers.SerializerMethodField()
    primary_ticket_attachment = serializers.SerializerMethodField()
    check_in_opens_at = serializers.SerializerMethodField()
    check_in_until_at = serializers.SerializerMethodField()
    check_out_by_at = serializers.SerializerMethodField()
    placement_mode = serializers.SerializerMethodField()
    placement_anchor_item = serializers.SerializerMethodField()
    placement_anchor_title = serializers.SerializerMethodField()
    placement_is_active = serializers.SerializerMethodField()
    placement_note = serializers.SerializerMethodField()
    display_anchor_at = serializers.SerializerMethodField()
    display_anchor_source = serializers.SerializerMethodField()
    location_category = serializers.SerializerMethodField()
    directions_url = serializers.SerializerMethodField()

    class Meta:
        model = TimelineItem
        fields = (
            "id",
            "trip",
            "trip_title",
            "trip_timezone",
            "plan",
            "plan_title",
            "occurrence_kind",
            "sequence",
            "type",
            "location_category",
            "title",
            "title_override",
            "display_title",
            "description",
            "start_at",
            "end_at",
            "be_there_at",
            "check_in_opens_at",
            "check_in_until_at",
            "check_out_by_at",
            "placement_mode",
            "placement_anchor_item",
            "placement_anchor_title",
            "placement_is_active",
            "placement_note",
            "display_anchor_at",
            "display_anchor_source",
            "timezone",
            "location_name",
            "address",
            "maps_url",
            "directions_url",
            "latitude",
            "longitude",
            "place",
            "origin_place",
            "destination_place",
            "origin_item",
            "destination_item",
            "origin_name",
            "destination_name",
            "provider_name",
            "reference_code",
            "cost_amount",
            "cost_currency",
            "payment_status",
            "status",
            "manual_order",
            "links_count",
            "attachments_count",
            "checklist_open_count",
            "trip_access_role",
            "primary_ticket_url",
            "primary_ticket_attachment",
            "links",
            "plan_links",
            "checklist_items",
            "attachments",
            "plan_attachments",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    def get_links_count(self, obj):
        return getattr(obj, "links_count", obj.links.count())

    def get_attachments_count(self, obj):
        return getattr(obj, "attachments_count", obj.attachments.count())

    def get_checklist_open_count(self, obj):
        return getattr(
            obj,
            "checklist_open_count",
            obj.checklist_items.filter(is_done=False).count(),
        )

    def get_trip_access_role(self, obj):
        request = self.context.get("request")
        if request is None:
            return "owner"
        return trip_role_for_user(request.user, obj.trip) or "owner"

    def get_primary_ticket_url(self, obj):
        item_ticket = next(
            (link.url for link in obj.links.all() if link.link_type == "ticket"), None
        )
        if item_ticket:
            return item_ticket
        if obj.plan_id:
            return next(
                (
                    link.url
                    for link in obj.plan.links.all()
                    if link.link_type == "ticket"
                ),
                None,
            )
        return None

    def get_primary_ticket_attachment(self, obj):
        item_ticket = next(
            (
                attachment
                for attachment in obj.attachments.all()
                if attachment.attachment_type == "ticket"
            ),
            None,
        )
        if item_ticket:
            return TimelineAttachmentSerializer(item_ticket).data
        if obj.plan_id:
            plan_ticket = next(
                (
                    attachment
                    for attachment in obj.plan.attachments.all()
                    if attachment.attachment_type == "ticket"
                ),
                None,
            )
            if plan_ticket:
                return TimelineAttachmentSerializer(plan_ticket).data
        return None

    def get_check_in_opens_at(self, obj):
        if obj.type != TimelineItem.ItemType.HOTEL or not obj.plan_id:
            return None
        return obj.plan.check_in_opens_at

    def get_check_in_until_at(self, obj):
        if obj.type != TimelineItem.ItemType.HOTEL or not obj.plan_id:
            return None
        return obj.plan.check_in_until_at

    def get_check_out_by_at(self, obj):
        if obj.type != TimelineItem.ItemType.HOTEL or not obj.plan_id:
            return None
        return obj.plan.check_out_by_at

    def get_placement_mode(self, obj):
        placement = placement_for_item(obj)
        if placement is None:
            return TimelineOccurrencePlacement.Mode.AUTO
        return placement.mode

    def get_placement_anchor_item(self, obj):
        placement = placement_for_item(obj)
        return (
            str(placement.anchor_item_id)
            if placement and placement.anchor_item_id
            else None
        )

    def get_placement_anchor_title(self, obj):
        placement = placement_for_item(obj)
        if not placement or placement.anchor_item is None:
            return None
        return placement.anchor_item.display_title or placement.anchor_item.title

    def get_placement_is_active(self, obj):
        return placement_is_active(obj)

    def get_placement_note(self, obj):
        return placement_note(obj)

    def get_display_anchor_at(self, obj):
        anchor_at, _source = display_anchor_for_item(obj)
        return anchor_at

    def get_display_anchor_source(self, obj):
        _anchor_at, source = display_anchor_for_item(obj)
        return source

    def get_location_category(self, obj):
        return timeline_location_category(obj.type)

    def get_directions_url(self, obj):
        # Only a transfer runs *between* two places. A flight also has two
        # endpoints, but driving directions between two airports is not what
        # anyone wants from it, so the type gates this rather than the
        # occurrence kind — which also covers transfers stored before
        # occurrences existed.
        if obj.type != TimelinePlan.ItemType.TRANSPORT:
            return None
        return build_transfer_directions_url(obj)


def _item_label(item):
    return (
        item.location_name
        or item.destination_name
        or item.origin_name
        or item.display_title
        or item.title
    )


def _validate_transfer_endpoint_trip(attrs, instance, field_name, trip=None):
    item = attrs.get(field_name, empty)
    if item is empty:
        return
    if item is None:
        return
    trip = trip or attrs.get("trip") or getattr(instance, "trip", None)
    if trip is not None and item.trip_id != trip.id:
        raise serializers.ValidationError(
            {field_name: ["Selected place must belong to the same trip."]}
        )


def _fill_transfer_from_known_places(attrs):
    origin = attrs.get("origin_item")
    destination = attrs.get("destination_item")

    if origin is not None and not attrs.get("origin_name"):
        attrs["origin_name"] = _item_label(origin)
    if destination is not None and not attrs.get("destination_name"):
        attrs["destination_name"] = _item_label(destination)

    if attrs.get("maps_url") or origin is None or destination is None:
        return
    if None in {
        origin.latitude,
        origin.longitude,
        destination.latitude,
        destination.longitude,
    }:
        return

    attrs["maps_url"] = build_google_maps_directions_url(
        origin.latitude,
        origin.longitude,
        destination.latitude,
        destination.longitude,
    )


def _maps_url_changed(instance, attrs):
    if "maps_url" not in attrs:
        return False
    if instance is None:
        return bool(attrs.get("maps_url"))
    return attrs.get("maps_url") != getattr(instance, "maps_url", None)


def _fill_coordinates_from_maps_url(instance, attrs):
    if (
        "latitude" in attrs
        or "longitude" in attrs
        or not _maps_url_changed(instance, attrs)
    ):
        return
    coordinates = parse_maps_url_coordinates(attrs.get("maps_url"))
    if coordinates is None:
        return
    attrs["latitude"], attrs["longitude"] = coordinates


def _validate_place_ownership(attrs, instance, trip):
    resolved_trip = trip or getattr(instance, "trip", None)
    for field_name in ("place", "origin_place", "destination_place"):
        place = attrs.get(field_name, empty)
        if place is empty or place is None:
            continue
        if resolved_trip is None or place.owner_id != resolved_trip.owner_id:
            raise serializers.ValidationError(
                {field_name: ["Place is not available for this trip."]}
            )


def _resolve_place_reference(reference, trip):
    if reference is empty:
        return empty
    if reference is None:
        return None
    return resolve_and_attach_trip_place(
        trip,
        place_id=reference.get("place_id"),
        place_data=reference.get("place_input"),
        category=reference.get("category", TripPlace.Category.OTHER),
        label=reference.get("label", ""),
    )


class TimelineItemWriteSerializer(serializers.ModelSerializer):
    latitude = CoordinateDecimalField(
        coordinate_type="latitude", required=False, allow_null=True
    )
    longitude = CoordinateDecimalField(
        coordinate_type="longitude", required=False, allow_null=True
    )
    location_ref = PlaceReferenceSerializer(write_only=True, required=False, allow_null=True)
    origin_ref = PlaceReferenceSerializer(write_only=True, required=False, allow_null=True)
    destination_ref = PlaceReferenceSerializer(write_only=True, required=False, allow_null=True)

    class Meta:
        model = TimelineItem
        fields = (
            "id",
            "trip",
            "plan",
            "occurrence_kind",
            "sequence",
            "type",
            "title",
            "title_override",
            "description",
            "start_at",
            "end_at",
            "be_there_at",
            "timezone",
            "location_name",
            "address",
            "maps_url",
            "latitude",
            "longitude",
            "place",
            "origin_place",
            "destination_place",
            "location_ref",
            "origin_ref",
            "destination_ref",
            "origin_item",
            "destination_item",
            "origin_name",
            "destination_name",
            "provider_name",
            "reference_code",
            "cost_amount",
            "cost_currency",
            "payment_status",
            "status",
            "manual_order",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "trip", "created_at", "updated_at")

    def validate(self, attrs):
        start_at = attrs.get("start_at", getattr(self.instance, "start_at", None))
        end_at = attrs.get("end_at", getattr(self.instance, "end_at", None))
        be_there_at = attrs.get(
            "be_there_at", getattr(self.instance, "be_there_at", None)
        )

        if start_at and end_at and end_at < start_at:
            raise serializers.ValidationError(
                {"end_at": ["End time cannot be earlier than start time."]}
            )
        if be_there_at and end_at and be_there_at > end_at:
            raise serializers.ValidationError(
                {"be_there_at": ["Be-there-at cannot be after the item ends."]}
            )

        _validate_transfer_endpoint_trip(
            attrs, self.instance, "origin_item", self.context.get("trip")
        )
        _validate_transfer_endpoint_trip(
            attrs, self.instance, "destination_item", self.context.get("trip")
        )
        _fill_transfer_from_known_places(attrs)
        _fill_coordinates_from_maps_url(self.instance, attrs)
        _validate_place_ownership(
            attrs, self.instance, self.context.get("trip")
        )
        return attrs

    def _apply_references(self, validated_data, trip):
        for reference_field, model_field in (
            ("location_ref", "place"),
            ("origin_ref", "origin_place"),
            ("destination_ref", "destination_place"),
        ):
            reference = validated_data.pop(reference_field, empty)
            resolved = _resolve_place_reference(reference, trip)
            if resolved is not empty:
                validated_data[model_field] = resolved

    @transaction.atomic
    def create(self, validated_data):
        trip = validated_data.get("trip") or self.context.get("trip")
        self._apply_references(validated_data, trip)
        return super().create(validated_data)

    @transaction.atomic
    def update(self, instance, validated_data):
        self._apply_references(validated_data, instance.trip)
        instance = super().update(instance, validated_data)
        self._cascade_completed_status(instance)
        return instance

    def _cascade_completed_status(self, instance):
        if (
            instance.status != TimelineItem.Status.COMPLETED
            or not instance.plan_id
        ):
            return

        paired_occurrence = {
            TimelineItem.OccurrenceKind.ARRIVAL: TimelineItem.OccurrenceKind.DEPARTURE,
            TimelineItem.OccurrenceKind.CHECK_OUT: TimelineItem.OccurrenceKind.CHECK_IN,
        }.get(instance.occurrence_kind)
        if paired_occurrence is None or instance.sequence == 0:
            return

        TimelineItem.objects.filter(
            plan_id=instance.plan_id,
            occurrence_kind=paired_occurrence,
            sequence=instance.sequence - 1,
        ).exclude(status=TimelineItem.Status.COMPLETED).update(
            status=TimelineItem.Status.COMPLETED
        )

    def to_representation(self, instance):
        return TimelineItemReadSerializer(instance, context=self.context).data


class OptionalBooleanField(serializers.BooleanField):
    def get_value(self, dictionary):
        if self.field_name not in dictionary:
            return empty
        return super().get_value(dictionary)


class TimelineQuerySerializer(serializers.Serializer):
    VIEW_CHOICES = (
        ("chronological", "Chronological"),
        ("manual", "Manual"),
    )

    q = serializers.CharField(required=False, allow_blank=True)
    type = serializers.ChoiceField(
        choices=TimelineItem.ItemType.choices,
        required=False,
    )
    status = serializers.ChoiceField(
        choices=TimelineItem.Status.choices,
        required=False,
    )
    view = serializers.ChoiceField(
        choices=VIEW_CHOICES,
        required=False,
        default="chronological",
    )
    has_links = OptionalBooleanField(required=False)
    has_attachments = OptionalBooleanField(required=False)
    has_open_checklist = OptionalBooleanField(required=False)


class TimelineTodayQuerySerializer(serializers.Serializer):
    date = serializers.DateField(required=False)
    timezone = serializers.CharField(required=False, allow_blank=True)


class TimelineReorderSerializer(serializers.Serializer):
    item_ids = serializers.ListField(
        child=serializers.UUIDField(),
        allow_empty=False,
    )

    def validate_item_ids(self, value):
        if len(value) != len(set(value)):
            raise serializers.ValidationError(
                "Each timeline item can appear only once."
            )
        return value


class TravelLegSerializer(serializers.ModelSerializer):
    origin_ref = PlaceReferenceSerializer(write_only=True, required=False, allow_null=True)
    destination_ref = PlaceReferenceSerializer(write_only=True, required=False, allow_null=True)

    class Meta:
        model = TravelLeg
        fields = (
            "id",
            "sequence",
            "origin_name",
            "destination_name",
            "origin_place",
            "destination_place",
            "origin_ref",
            "destination_ref",
            "depart_at",
            "arrive_at",
            "be_there_at",
            "depart_location_name",
            "arrive_location_name",
            "maps_url",
            "provider_name",
            "reference_code",
            "timezone",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")

    def validate(self, attrs):
        depart_at = attrs.get("depart_at", getattr(self.instance, "depart_at", None))
        arrive_at = attrs.get("arrive_at", getattr(self.instance, "arrive_at", None))
        be_there_at = attrs.get(
            "be_there_at", getattr(self.instance, "be_there_at", None)
        )
        if depart_at and arrive_at and arrive_at < depart_at:
            raise serializers.ValidationError(
                {"arrive_at": ["Arrival time cannot be earlier than departure time."]}
            )
        if be_there_at and depart_at and be_there_at > depart_at:
            raise serializers.ValidationError(
                {"be_there_at": ["Be-there-at cannot be after departure time."]}
            )
        trip = self.context.get("trip")
        if trip is not None:
            for field_name in ("origin_place", "destination_place"):
                place = attrs.get(field_name)
                if place is not None and place.owner_id != trip.owner_id:
                    raise serializers.ValidationError(
                        {field_name: ["Place is not available for this trip."]}
                    )
        return attrs


class TimelineOccurrencePlacementSerializer(serializers.ModelSerializer):
    anchor_item = serializers.UUIDField(required=False, allow_null=True)
    anchor_item_title = serializers.CharField(
        source="anchor_item.display_title",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = TimelineOccurrencePlacement
        fields = (
            "id",
            "occurrence_kind",
            "sequence",
            "mode",
            "anchor_item",
            "anchor_item_title",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "anchor_item_title", "created_at", "updated_at")

    def to_internal_value(self, data):
        normalized = dict(data)
        if normalized.get("anchor_item") in {"", None}:
            normalized["anchor_item"] = None
        return super().to_internal_value(normalized)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["anchor_item"] = (
            str(instance.anchor_item_id) if instance.anchor_item_id else None
        )
        return data


def _placement_items_for_plan(plan):
    return [
        item
        for item in plan.timeline_items.all()
        if item.occurrence_kind in PLACEMENT_SUPPORTED_OCCURRENCES
    ]


class TimelinePlanSerializer(serializers.ModelSerializer):
    latitude = CoordinateDecimalField(
        coordinate_type="latitude", required=False, allow_null=True
    )
    longitude = CoordinateDecimalField(
        coordinate_type="longitude", required=False, allow_null=True
    )
    trip_title = serializers.CharField(source="trip.title", read_only=True)
    trip_timezone = serializers.CharField(source="trip.timezone", read_only=True)
    display_title = serializers.CharField(read_only=True)
    generated_title = serializers.CharField(read_only=True)
    legs = TravelLegSerializer(many=True, required=False)
    links = TimelineItemLinkSerializer(many=True, read_only=True)
    attachments = TimelineAttachmentSerializer(many=True, read_only=True)
    timeline_items = TimelineItemReadSerializer(many=True, read_only=True)
    placements = serializers.SerializerMethodField()
    trip_access_role = serializers.SerializerMethodField()
    location_category = serializers.SerializerMethodField()
    location_ref = PlaceReferenceSerializer(write_only=True, required=False, allow_null=True)
    origin_ref = PlaceReferenceSerializer(write_only=True, required=False, allow_null=True)
    destination_ref = PlaceReferenceSerializer(write_only=True, required=False, allow_null=True)
    directions_url = serializers.SerializerMethodField()

    class Meta:
        model = TimelinePlan
        fields = (
            "id",
            "trip",
            "trip_title",
            "trip_timezone",
            "type",
            "location_category",
            "title_override",
            "display_title",
            "generated_title",
            "description",
            "start_at",
            "end_at",
            "be_there_at",
            "check_in_opens_at",
            "check_in_until_at",
            "check_out_by_at",
            "timezone",
            "location_name",
            "address",
            "maps_url",
            "directions_url",
            "latitude",
            "longitude",
            "place",
            "origin_place",
            "destination_place",
            "location_ref",
            "origin_ref",
            "destination_ref",
            "origin_item",
            "destination_item",
            "origin_name",
            "destination_name",
            "provider_name",
            "reference_code",
            "cost_amount",
            "cost_currency",
            "payment_status",
            "status",
            "manual_order",
            "legs",
            "placements",
            "links",
            "attachments",
            "timeline_items",
            "trip_access_role",
            "location_category",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "trip",
            "trip_title",
            "trip_timezone",
            "display_title",
            "generated_title",
            "links",
            "attachments",
            "timeline_items",
            "placements",
            "trip_access_role",
            "location_category",
            "created_at",
            "updated_at",
        )

    def validate(self, attrs):
        item_type = attrs.get("type", getattr(self.instance, "type", None))
        title_override = attrs.get(
            "title_override", getattr(self.instance, "title_override", None)
        )
        title_is_being_set = (
            self.instance is None or "type" in attrs or "title_override" in attrs
        )
        if (
            item_type == TimelinePlan.ItemType.EVENT
            and title_is_being_set
            and not (title_override or "").strip()
        ):
            raise serializers.ValidationError(
                {"title_override": ["Enter a title for this event."]}
            )
        if "title_override" in attrs and isinstance(title_override, str):
            attrs["title_override"] = title_override.strip() or None
        start_at = attrs.get("start_at", getattr(self.instance, "start_at", None))
        end_at = attrs.get("end_at", getattr(self.instance, "end_at", None))
        be_there_at = attrs.get(
            "be_there_at", getattr(self.instance, "be_there_at", None)
        )
        check_in_opens_at = attrs.get(
            "check_in_opens_at",
            getattr(self.instance, "check_in_opens_at", None),
        )
        check_in_until_at = attrs.get(
            "check_in_until_at",
            getattr(self.instance, "check_in_until_at", None),
        )
        check_out_by_at = attrs.get(
            "check_out_by_at",
            getattr(self.instance, "check_out_by_at", None),
        )
        if start_at and end_at and end_at < start_at:
            raise serializers.ValidationError(
                {"end_at": ["End time cannot be earlier than start time."]}
            )
        if be_there_at and start_at and be_there_at > start_at:
            raise serializers.ValidationError(
                {"be_there_at": ["Be-there-at cannot be after start time."]}
            )
        if item_type != TimelinePlan.ItemType.HOTEL and any(
            [check_in_opens_at, check_in_until_at, check_out_by_at]
        ):
            raise serializers.ValidationError(
                {"type": ["Hotel timing windows are only available for stay items."]}
            )
        if (
            check_in_opens_at
            and check_in_until_at
            and check_in_until_at < check_in_opens_at
        ):
            raise serializers.ValidationError(
                {
                    "check_in_until_at": [
                        "Check-in until cannot be earlier than check-in opens."
                    ]
                }
            )
        _validate_transfer_endpoint_trip(
            attrs, self.instance, "origin_item", self.context.get("trip")
        )
        _validate_transfer_endpoint_trip(
            attrs, self.instance, "destination_item", self.context.get("trip")
        )
        _fill_transfer_from_known_places(attrs)
        _fill_coordinates_from_maps_url(self.instance, attrs)
        _validate_place_ownership(
            attrs, self.instance, self.context.get("trip")
        )
        resolved_trip = self.context.get("trip") or getattr(self.instance, "trip", None)
        if resolved_trip is not None:
            for leg in attrs.get("legs", []):
                for field_name in ("origin_place", "destination_place"):
                    place = leg.get(field_name)
                    if place is not None and place.owner_id != resolved_trip.owner_id:
                        raise serializers.ValidationError(
                            {"legs": [{field_name: ["Place is not available for this trip."]}]}
                        )
        return attrs

    def get_trip_access_role(self, obj):
        request = self.context.get("request")
        if request is None:
            return "owner"
        return trip_role_for_user(request.user, obj.trip) or "owner"

    def get_location_category(self, obj):
        return timeline_location_category(obj.type)

    def get_directions_url(self, obj):
        if obj.type != TimelinePlan.ItemType.TRANSPORT:
            return None
        return build_transfer_directions_url(obj)

    def get_placements(self, obj):
        placements = list(obj.placements.select_related("anchor_item").all())
        placements_by_key = {
            (placement.occurrence_kind, placement.sequence): placement
            for placement in placements
        }
        synthetic = []
        for item in _placement_items_for_plan(obj):
            placement = placements_by_key.get((item.occurrence_kind, item.sequence))
            if placement:
                synthetic.append(
                    TimelineOccurrencePlacementSerializer(
                        placement,
                        context=self.context,
                    ).data
                )
                continue
            synthetic.append(
                {
                    "id": None,
                    "occurrence_kind": item.occurrence_kind,
                    "sequence": item.sequence,
                    "mode": TimelineOccurrencePlacement.Mode.AUTO,
                    "anchor_item": None,
                    "anchor_item_title": None,
                    "created_at": None,
                    "updated_at": None,
                }
            )
        return synthetic

    def _replace_legs(self, plan, legs_data):
        if legs_data is None:
            return
        plan.legs.all().delete()
        for index, leg_data in enumerate(legs_data):
            for reference_field, model_field in (
                ("origin_ref", "origin_place"),
                ("destination_ref", "destination_place"),
            ):
                reference = leg_data.pop(reference_field, empty)
                resolved = _resolve_place_reference(reference, plan.trip)
                if resolved is not empty:
                    leg_data[model_field] = resolved
            TravelLeg.objects.create(
                plan=plan,
                sequence=leg_data.get("sequence", index),
                **{key: value for key, value in leg_data.items() if key != "sequence"},
            )

    def _apply_references(self, validated_data, trip):
        for reference_field, model_field in (
            ("location_ref", "place"),
            ("origin_ref", "origin_place"),
            ("destination_ref", "destination_place"),
        ):
            reference = validated_data.pop(reference_field, empty)
            resolved = _resolve_place_reference(reference, trip)
            if resolved is not empty:
                validated_data[model_field] = resolved

    def _replace_placements(self, plan, placements_data):
        if placements_data is None:
            return

        current_items = {
            (item.occurrence_kind, item.sequence): item
            for item in _placement_items_for_plan(plan)
        }
        supported_keys = set(current_items.keys())
        seen = set()
        replacements = []
        for placement_data in placements_data:
            occurrence_kind = placement_data["occurrence_kind"]
            sequence = placement_data["sequence"]
            key = (occurrence_kind, sequence)
            if key not in supported_keys:
                raise serializers.ValidationError(
                    {
                        "placements": [
                            "Placement is only available for current generated timeline occurrences."
                        ]
                    }
                )
            if key in seen:
                raise serializers.ValidationError(
                    {
                        "placements": [
                            "Each occurrence can appear only once in placements."
                        ]
                    }
                )
            seen.add(key)

            mode = placement_data["mode"]
            anchor_item_id = placement_data.get("anchor_item")
            if mode == TimelineOccurrencePlacement.Mode.AUTO:
                if anchor_item_id is not None:
                    raise serializers.ValidationError(
                        {
                            "placements": [
                                "Auto placement cannot include an anchor item."
                            ]
                        }
                    )
                continue

            if anchor_item_id is None:
                raise serializers.ValidationError(
                    {"placements": ["Pinned placement requires an anchor item."]}
                )

            try:
                anchor_item = TimelineItem.objects.get(id=anchor_item_id)
            except TimelineItem.DoesNotExist as error:
                raise serializers.ValidationError(
                    {"placements": ["Pinned placement anchor item was not found."]}
                ) from error

            if anchor_item.trip_id != plan.trip_id:
                raise serializers.ValidationError(
                    {
                        "placements": [
                            "Pinned placement anchor must belong to the same trip."
                        ]
                    }
                )

            current_occurrence = current_items.get(key)
            if current_occurrence and anchor_item.id == current_occurrence.id:
                raise serializers.ValidationError(
                    {
                        "placements": [
                            "An occurrence cannot be pinned relative to itself."
                        ]
                    }
                )

            if anchor_item.plan_id == plan.id:
                allow_same_plan_check_out_anchor = (
                    current_occurrence is not None
                    and current_occurrence.occurrence_kind
                    == TimelineItem.OccurrenceKind.CHECK_OUT
                    and anchor_item.occurrence_kind
                    == TimelineItem.OccurrenceKind.CHECK_IN
                )
                if allow_same_plan_check_out_anchor:
                    replacements.append(
                        TimelineOccurrencePlacement(
                            plan=plan,
                            occurrence_kind=occurrence_kind,
                            sequence=sequence,
                            mode=mode,
                            anchor_item=anchor_item,
                        )
                    )
                    continue
                raise serializers.ValidationError(
                    {
                        "placements": [
                            "Occurrences cannot be pinned relative to another occurrence from the same plan."
                        ]
                    }
                )

            replacements.append(
                TimelineOccurrencePlacement(
                    plan=plan,
                    occurrence_kind=occurrence_kind,
                    sequence=sequence,
                    mode=mode,
                    anchor_item=anchor_item,
                )
            )

        plan.placements.all().delete()
        if replacements:
            TimelineOccurrencePlacement.objects.bulk_create(replacements)

    def create(self, validated_data):
        legs_data = validated_data.pop("legs", None)
        placements_data = self.initial_data.get("placements")
        validated_placements = None
        if placements_data is not None:
            serializer = TimelineOccurrencePlacementSerializer(
                data=placements_data, many=True
            )
            serializer.is_valid(raise_exception=True)
            validated_placements = serializer.validated_data
        with transaction.atomic():
            self._apply_references(validated_data, validated_data["trip"])
            plan = TimelinePlan.objects.create(**validated_data)
            self._replace_legs(plan, legs_data)
            sync_plan_occurrences(plan)
            self._replace_placements(plan, validated_placements or [])
        return plan

    def update(self, instance, validated_data):
        legs_data = validated_data.pop("legs", None)
        placements_data = self.initial_data.get("placements", empty)
        with transaction.atomic():
            self._apply_references(validated_data, instance.trip)
            for key, value in validated_data.items():
                setattr(instance, key, value)
            instance.save()
            self._replace_legs(instance, legs_data)
            sync_plan_occurrences(instance)
            if placements_data is not empty:
                serializer = TimelineOccurrencePlacementSerializer(
                    data=placements_data, many=True
                )
                serializer.is_valid(raise_exception=True)
                self._replace_placements(instance, serializer.validated_data)
        return instance
