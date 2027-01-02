import os
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import serializers

from apps.attachments.images import optimize_uploaded_image
from apps.attachments.models import MediaAsset
from apps.common.fields import CoordinateDecimalField
from apps.timeline.models import TimelineItem
from apps.timeline.serializers import TimelineItemReadSerializer
from apps.timeline.services.gap_calculator import add_gap_metadata
from apps.timeline.services.today import (
    find_current_city,
    find_current_lodging,
    item_occurs_on_local_date,
    items_in_window,
    resolve_display_timezone,
)
from apps.timeline.services.timeline_ordering import get_timeline_items
from apps.timeline.services.transfer_labels import (
    ENDPOINT_PREFETCH,
    ENDPOINT_RELATIONS,
    PLAN_LEG_LOADING,
    endpoint_loading,
)
from apps.timeline.services.warnings import build_trip_summary, collect_item_warnings
from apps.timeline.services.maps import resolve_maps_url
from apps.sharing.services import trip_role_for_user

from .models import Place, Trip, TripDestination, TripPlace
from .services.places import resolve_owner_place


def _validate_coordinate_pair(attrs, latitude_field, longitude_field, instance=None):
    latitude = attrs.get(latitude_field, getattr(instance, latitude_field, None))
    longitude = attrs.get(longitude_field, getattr(instance, longitude_field, None))
    if (latitude is None) != (longitude is None):
        raise serializers.ValidationError(
            {longitude_field: ["Latitude and longitude must be supplied together."]}
        )


class PlaceSerializer(serializers.ModelSerializer):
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
    effective_address = serializers.CharField(read_only=True, allow_null=True)
    effective_locality_name = serializers.CharField(read_only=True, allow_null=True)
    effective_country_code = serializers.CharField(read_only=True, allow_blank=True)
    effective_latitude = CoordinateDecimalField(
        coordinate_type="latitude", read_only=True, allow_null=True
    )
    effective_longitude = CoordinateDecimalField(
        coordinate_type="longitude", read_only=True, allow_null=True
    )

    class Meta:
        model = Place
        fields = (
            "id",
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
            "provider_refreshed_at",
            "effective_address",
            "effective_locality_name",
            "effective_country_code",
            "effective_latitude",
            "effective_longitude",
            "timezone",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            # Derived from the coordinates on save, never supplied by a client.
            "timezone",
            "provider_refreshed_at",
            "effective_address",
            "effective_locality_name",
            "effective_country_code",
            "effective_latitude",
            "effective_longitude",
            "created_at",
            "updated_at",
        )

    def validate_provider_types(self, value):
        if not isinstance(value, list) or not all(
            isinstance(item, str) for item in value
        ):
            raise serializers.ValidationError("Provider types must be a list of strings.")
        return value

    def validate(self, attrs):
        _validate_coordinate_pair(attrs, "latitude", "longitude", self.instance)
        _validate_coordinate_pair(
            attrs,
            "provider_latitude",
            "provider_longitude",
            self.instance,
        )
        provider = attrs.get("provider", getattr(self.instance, "provider", None))
        provider_place_id = attrs.get(
            "provider_place_id",
            getattr(self.instance, "provider_place_id", ""),
        )
        if provider == Place.Provider.GOOGLE and not provider_place_id:
            raise serializers.ValidationError(
                {"provider_place_id": ["Google places require a provider place ID."]}
            )
        if provider == Place.Provider.CUSTOM and provider_place_id:
            raise serializers.ValidationError(
                {"provider_place_id": ["Custom places cannot use a provider place ID."]}
            )
        return attrs


class PlaceUpdateSerializer(serializers.ModelSerializer):
    """Editable user overrides for a place, excluding provider identity data."""

    latitude = CoordinateDecimalField(
        coordinate_type="latitude", required=False, allow_null=True
    )
    longitude = CoordinateDecimalField(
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
        )
        extra_kwargs = {
            "name": {"required": False},
            "address": {"required": False, "allow_null": True},
            "locality_name": {"required": False, "allow_null": True},
            "country_code": {"required": False, "allow_blank": True},
        }

    def to_internal_value(self, data):
        if isinstance(data, dict):
            unknown_fields = set(data) - set(self.fields)
            if unknown_fields:
                raise serializers.ValidationError(
                    {
                        field: ["This field cannot be edited."]
                        for field in sorted(unknown_fields)
                    }
                )
        return super().to_internal_value(data)

    def validate_country_code(self, value):
        return value.upper()

    def validate(self, attrs):
        _validate_coordinate_pair(attrs, "latitude", "longitude")
        return attrs


class MapsUrlVerificationSerializer(serializers.Serializer):
    maps_url = serializers.URLField(max_length=1000)

    def resolve(self):
        return resolve_maps_url(self.validated_data["maps_url"])


class TripPlaceSerializer(serializers.ModelSerializer):
    place = PlaceSerializer(read_only=True)
    place_id = serializers.UUIDField(write_only=True, required=False)
    place_input = PlaceSerializer(write_only=True, required=False)
    place_updates = PlaceUpdateSerializer(write_only=True, required=False)

    class Meta:
        model = TripPlace
        fields = (
            "id",
            "trip",
            "place",
            "place_id",
            "place_input",
            "place_updates",
            "label",
            "notes",
            "category",
            "sequence",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "trip", "place", "created_at", "updated_at")

    def validate(self, attrs):
        if self.instance is None:
            if "place_updates" in attrs:
                raise serializers.ValidationError(
                    {"place_updates": ["Use place_input when creating a saved place."]}
                )
            has_place_id = "place_id" in attrs
            has_place_input = "place_input" in attrs
            if has_place_id == has_place_input:
                raise serializers.ValidationError(
                    "Supply exactly one of place_id or place_input."
                )
        elif "place_id" in attrs or "place_input" in attrs:
            raise serializers.ValidationError(
                "The associated place cannot be changed; create a new association instead."
            )
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        trip = self.context["trip"]
        place_id = validated_data.pop("place_id", None)
        place_data = validated_data.pop("place_input", None)
        place = resolve_owner_place(
            trip,
            place_id=place_id,
            place_data=place_data,
        )
        if TripPlace.objects.filter(trip=trip, place=place).exists():
            raise serializers.ValidationError(
                {"place_id": ["This place is already attached to the trip."]}
            )
        return TripPlace.objects.create(trip=trip, place=place, **validated_data)

    @transaction.atomic
    def update(self, instance, validated_data):
        place_updates = validated_data.pop("place_updates", None)
        trip_place = super().update(instance, validated_data)
        if place_updates is not None:
            PlaceUpdateSerializer().update(trip_place.place, place_updates)
        return trip_place


class TripDestinationSerializer(serializers.ModelSerializer):
    place = PlaceSerializer(read_only=True)
    place_id = serializers.UUIDField(
        write_only=True, required=False, allow_null=True
    )
    latitude = CoordinateDecimalField(
        coordinate_type="latitude", required=False, allow_null=True
    )
    longitude = CoordinateDecimalField(
        coordinate_type="longitude", required=False, allow_null=True
    )
    effective_latitude = CoordinateDecimalField(
        coordinate_type="latitude", read_only=True, allow_null=True
    )
    effective_longitude = CoordinateDecimalField(
        coordinate_type="longitude", read_only=True, allow_null=True
    )

    class Meta:
        model = TripDestination
        fields = (
            "id",
            "trip",
            "place",
            "place_id",
            "label",
            "country_code",
            "latitude",
            "longitude",
            "effective_latitude",
            "effective_longitude",
            "sequence",
            "source",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "trip",
            "place",
            "effective_latitude",
            "effective_longitude",
            "created_at",
            "updated_at",
        )

    def validate_country_code(self, value):
        return value.upper()

    def validate(self, attrs):
        _validate_coordinate_pair(attrs, "latitude", "longitude", self.instance)
        trip = self.context["trip"]
        if "place_id" in attrs:
            place_id = attrs["place_id"]
            if place_id is None:
                attrs["place"] = None
            else:
                try:
                    attrs["place"] = Place.objects.get(id=place_id, owner=trip.owner)
                except Place.DoesNotExist as exc:
                    raise serializers.ValidationError(
                        {"place_id": ["Place is not available for this trip."]}
                    ) from exc
            attrs.pop("place_id")

        place = attrs.get("place", getattr(self.instance, "place", None))
        latitude = attrs.get("latitude", getattr(self.instance, "latitude", None))
        longitude = attrs.get("longitude", getattr(self.instance, "longitude", None))
        if latitude is None and longitude is None:
            if not place or place.effective_latitude is None or place.effective_longitude is None:
                raise serializers.ValidationError(
                    {"latitude": ["A destination requires coordinates or a located place."]}
                )
        if place and self.instance is None and "source" not in attrs:
            attrs["source"] = TripDestination.Source.PLACE
        return attrs

    def create(self, validated_data):
        return TripDestination.objects.create(
            trip=self.context["trip"],
            **validated_data,
        )


class TripSerializer(serializers.ModelSerializer):
    items_count = serializers.IntegerField(read_only=True)
    media_count = serializers.IntegerField(read_only=True)
    # Memberships, so it counts everyone but the owner: 0 on a private trip.
    # The client uses it to decide whether naming who added a memory tells
    # anybody anything.
    collaborator_count = serializers.IntegerField(read_only=True, default=0)
    cover_media = serializers.PrimaryKeyRelatedField(
        queryset=MediaAsset.objects.all(),
        allow_null=True,
        required=False,
    )
    owner_username = serializers.CharField(source="owner.username", read_only=True)
    access_role = serializers.SerializerMethodField()
    is_owner = serializers.SerializerMethodField()

    class Meta:
        model = Trip
        fields = (
            "id",
            "title",
            "description",
            "start_date",
            "end_date",
            "main_location",
            "timezone",
            "currency",
            "visibility",
            "cover_image",
            "cover_media",
            "owner_username",
            "access_role",
            "is_owner",
            "items_count",
            "media_count",
            "collaborator_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "visibility",
            "owner_username",
            "access_role",
            "is_owner",
            "created_at",
            "updated_at",
            "items_count",
            "media_count",
            "collaborator_count",
        )

    def validate(self, attrs):
        start_date = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end_date = attrs.get("end_date", getattr(self.instance, "end_date", None))

        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError(
                {"end_date": ["End date cannot be earlier than start date."]}
            )

        return attrs

    def validate_cover_image(self, value):
        if value is None:
            return value

        extension = os.path.splitext(value.name)[1].lower()
        content_type = getattr(value, "content_type", "")
        if extension not in {".jpg", ".jpeg", ".png", ".webp"}:
            raise serializers.ValidationError("Unsupported cover image extension.")
        if content_type not in {"image/jpeg", "image/png", "image/webp"}:
            raise serializers.ValidationError("Unsupported cover image content type.")
        if value.size > settings.MAX_UPLOAD_SIZE_BYTES:
            raise serializers.ValidationError(
                f"File exceeds the {settings.MAX_UPLOAD_SIZE_MB}MB upload limit."
            )

        try:
            return optimize_uploaded_image(
                value,
                max_dimension=settings.MEDIA_IMAGE_MAX_DIMENSION,
                quality=settings.MEDIA_IMAGE_WEBP_QUALITY,
                method=settings.MEDIA_IMAGE_WEBP_METHOD,
            ).file
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc

    def validate_cover_media(self, value):
        if value is None:
            return value
        if (
            self.instance is None
            or value.trip_id != self.instance.pk
            or value.media_type != MediaAsset.MediaType.PHOTO
            or value.processing_status != MediaAsset.ProcessingStatus.READY
        ):
            raise serializers.ValidationError("Choose a photo from this trip.")
        return value

    def get_access_role(self, obj):
        request = self.context.get("request")
        if request is None:
            return "owner"
        return trip_role_for_user(request.user, obj) or "owner"

    def get_is_owner(self, obj):
        request = self.context.get("request")
        if request is None:
            return True
        return obj.owner_id == request.user.id


class TripTimelineResponseSerializer(serializers.Serializer):
    trip = TripSerializer()
    items = serializers.ListField()


class TripOverviewResponseSerializer(serializers.Serializer):
    trip = TripSerializer()
    summary = serializers.DictField()
    items = serializers.ListField()


class GlobeTripSerializer(TripSerializer):
    destinations = TripDestinationSerializer(many=True, read_only=True)

    class Meta(TripSerializer.Meta):
        fields = TripSerializer.Meta.fields + ("destinations",)


def _build_timeline_base_queryset(trip: Trip):
    return (
        TimelineItem.objects.filter(trip=trip)
        .annotate(
            links_count=Count("links", distinct=True),
            attachments_count=Count("attachments", distinct=True),
            checklist_open_count=Count(
                "checklist_items",
                filter=Q(checklist_items__is_done=False),
                distinct=True,
            ),
        )
        .select_related("trip", "plan", *ENDPOINT_RELATIONS)
        .prefetch_related(
            "links",
            "checklist_items",
            "attachments",
            "plan__links",
            "plan__attachments",
            "plan__placements__anchor_item",
            *ENDPOINT_PREFETCH,
            *endpoint_loading("plan__"),
            *(f"plan__{name}" for name in PLAN_LEG_LOADING),
        )
    )


def _apply_timeline_filters(queryset, timeline_filters: dict | None):
    if not timeline_filters:
        return queryset

    search_query = timeline_filters.get("q")
    if search_query:
        queryset = queryset.filter(
            Q(title__icontains=search_query)
            | Q(description__icontains=search_query)
            | Q(location_name__icontains=search_query)
            | Q(address__icontains=search_query)
            | Q(provider_name__icontains=search_query)
            | Q(reference_code__icontains=search_query)
        )

    item_type = timeline_filters.get("type")
    if item_type:
        queryset = queryset.filter(type=item_type)

    status = timeline_filters.get("status")
    if status:
        queryset = queryset.filter(status=status)

    for field_name, annotation in (
        ("has_links", "links_count"),
        ("has_attachments", "attachments_count"),
        ("has_open_checklist", "checklist_open_count"),
    ):
        value = timeline_filters.get(field_name)
        if value is True:
            queryset = queryset.filter(**{f"{annotation}__gt": 0})
        elif value is False:
            queryset = queryset.filter(**{annotation: 0})

    return queryset


def build_timeline_response(
    trip: Trip,
    request=None,
    timeline_filters: dict | None = None,
    view_mode: str = "chronological",
) -> dict:
    items = get_timeline_items(
        _apply_timeline_filters(
            _build_timeline_base_queryset(trip),
            timeline_filters=timeline_filters,
        ),
        view_mode=view_mode,
    )
    data = TimelineItemReadSerializer(
        items,
        many=True,
        context={"request": request} if request else {},
    ).data
    return {
        "trip": TripSerializer(trip, context={"request": request} if request else {}).data,
        "items": add_gap_metadata(data),
    }


def build_summary_response(trip: Trip) -> dict:
    items = get_timeline_items(
        TimelineItem.objects.filter(trip=trip)
        .select_related("trip", "plan")
        .prefetch_related("plan__placements__anchor_item")
    )
    return build_trip_summary(trip, items)


def build_overview_response(trip: Trip, request=None) -> dict:
    return {
        "trip": TripSerializer(trip, context={"request": request} if request else {}).data,
        "summary": build_summary_response(trip),
        "items": build_timeline_response(trip, request=request)["items"],
    }


def build_globe_response(trips, request=None) -> dict:
    return {
        "trips": GlobeTripSerializer(
            trips,
            many=True,
            context={"request": request} if request else {},
        ).data
    }


def build_map_data_response(trip: Trip, request=None) -> dict:
    legacy_items = (
        TimelineItem.objects.filter(trip=trip, place__isnull=True)
        .filter(
            Q(latitude__isnull=False, longitude__isnull=False)
            | (Q(maps_url__isnull=False) & ~Q(maps_url=""))
            | (Q(location_name__isnull=False) & ~Q(location_name=""))
            | (Q(address__isnull=False) & ~Q(address=""))
            | (Q(origin_name__isnull=False) & ~Q(origin_name=""))
            | (Q(destination_name__isnull=False) & ~Q(destination_name=""))
        )
        .select_related("trip", "plan")
        .order_by("manual_order", "created_at")
    )
    return {
        "trip": TripSerializer(
            trip,
            context={"request": request} if request else {},
        ).data,
        "destinations": TripDestinationSerializer(
            trip.destinations.select_related("place").all(),
            many=True,
            context={"trip": trip, "request": request},
        ).data,
        "places": TripPlaceSerializer(
            trip.trip_places.select_related("place").all(),
            many=True,
            context={"trip": trip, "request": request},
        ).data,
        "legacy_locations": [
            {
                "id": str(item.id),
                "source": "timeline_item",
                "title": item.display_title,
                "location_name": item.location_name,
                "address": item.address,
                "latitude": item.latitude,
                "longitude": item.longitude,
                "maps_url": item.maps_url,
            }
            for item in legacy_items
        ],
    }


def build_destination_candidates(trip: Trip) -> list[dict]:
    linked_place_ids = set()
    for place_id, origin_place_id, destination_place_id in TimelineItem.objects.filter(
        trip=trip
    ).values_list("place_id", "origin_place_id", "destination_place_id"):
        linked_place_ids.update(
            value
            for value in (place_id, origin_place_id, destination_place_id)
            if value is not None
        )

    existing_place_ids = set(
        trip.destinations.exclude(place_id=None).values_list("place_id", flat=True)
    )
    existing_keys = {
        (destination.label.strip().casefold(), destination.country_code.casefold())
        for destination in trip.destinations.all()
    }
    candidates = []
    seen = set()
    for trip_place in trip.trip_places.select_related("place").filter(
        place_id__in=linked_place_ids
    ):
        place = trip_place.place
        label = place.effective_locality_name
        country_code = place.effective_country_code or ""
        latitude = place.effective_latitude
        longitude = place.effective_longitude
        key = ((label or "").strip().casefold(), country_code.casefold())
        if (
            not label
            or latitude is None
            or longitude is None
            or place.id in existing_place_ids
            or key in existing_keys
            or key in seen
        ):
            continue
        seen.add(key)
        candidates.append(
            {
                "place_id": str(place.id),
                "label": label,
                "country_code": country_code,
                "latitude": f"{latitude:.7f}",
                "longitude": f"{longitude:.7f}",
                "source_place_name": trip_place.label or place.name,
            }
        )
    return candidates


# Today's alerts cover the day shown and the one after, not the whole trip: a
# missing detail on the last evening is not something to act on this morning.
TODAY_ALERT_WINDOW_DAYS = 2


def build_dashboard_response(trip: Trip, target_date, timezone_name, request=None):
    display_timezone = resolve_display_timezone(timezone_name or trip.timezone)
    target_date = target_date or timezone.localdate(timezone=display_timezone)
    all_items = list(get_timeline_items(_build_timeline_base_queryset(trip)))
    today_items = [
        item
        for item in all_items
        if item_occurs_on_local_date(item, target_date, display_timezone)
    ]
    current_lodging, check_out_at = find_current_lodging(
        all_items, target_date, display_timezone
    )
    window_ids = items_in_window(
        all_items, target_date, TODAY_ALERT_WINDOW_DAYS, display_timezone
    )
    missing_information, tight_gap_warnings = collect_item_warnings(all_items)
    tomorrow = target_date + timedelta(days=1)
    tomorrow_items = [
        item
        for item in all_items
        if item_occurs_on_local_date(item, tomorrow, display_timezone)
    ]
    summary = build_summary_response(trip)
    next_summary = summary.get("next_upcoming_item")
    next_item = (
        next((item for item in all_items if str(item.id) == next_summary["id"]), None)
        if next_summary
        else None
    )
    # "Where you are" only means something on the day it is asked about.
    is_today = target_date == timezone.localdate(timezone=display_timezone)
    current_city = (
        find_current_city(all_items, timezone.now(), current_lodging)
        if is_today
        else None
    )
    item_context = {"request": request} if request else {}
    return {
        "date": target_date,
        "timezone": str(display_timezone),
        "trip": TripSerializer(trip, context=item_context).data,
        "summary": summary,
        "current_city": current_city,
        "next_item": (
            TimelineItemReadSerializer(next_item, context=item_context).data
            if next_item
            else None
        ),
        "tomorrow_items": TimelineItemReadSerializer(
            tomorrow_items,
            many=True,
            context=item_context,
        ).data,
        "today_items": TimelineItemReadSerializer(
            today_items,
            many=True,
            context=item_context,
        ).data,
        "current_lodging": (
            TimelineItemReadSerializer(current_lodging, context=item_context).data
            if current_lodging
            else None
        ),
        "current_lodging_check_out_at": check_out_at,
        "alerts": {
            "start_date": target_date,
            "end_date": target_date + timedelta(days=TODAY_ALERT_WINDOW_DAYS - 1),
            "missing_information": [
                warning
                for warning in missing_information
                if warning["item_id"] in window_ids
            ],
            "tight_gap_warnings": [
                warning
                for warning in tight_gap_warnings
                if warning["item_id"] in window_ids
                or warning["next_item_id"] in window_ids
            ],
        },
    }
