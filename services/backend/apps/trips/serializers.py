from django.db.models import Count, Q
from rest_framework import serializers

from apps.timeline.models import TimelineItem
from apps.timeline.serializers import TimelineItemReadSerializer
from apps.timeline.services.gap_calculator import add_gap_metadata
from apps.timeline.services.timeline_ordering import get_timeline_items
from apps.timeline.services.warnings import build_trip_summary
from apps.sharing.services import trip_role_for_user

from .models import Trip


class TripSerializer(serializers.ModelSerializer):
    items_count = serializers.IntegerField(read_only=True)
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
            "owner_username",
            "access_role",
            "is_owner",
            "items_count",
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
        )

    def validate(self, attrs):
        start_date = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end_date = attrs.get("end_date", getattr(self.instance, "end_date", None))

        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError(
                {"end_date": ["End date cannot be earlier than start date."]}
            )

        return attrs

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
        .select_related("trip", "plan")
        .prefetch_related(
            "links",
            "checklist_items",
            "attachments",
            "plan__links",
            "plan__attachments",
            "plan__placements__anchor_item",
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
