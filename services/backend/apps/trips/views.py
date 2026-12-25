from django.http import HttpResponse
from django.db.models import (
    Case,
    Count,
    DateField,
    F,
    IntegerField,
    Max,
    OuterRef,
    Prefetch,
    Q,
    Subquery,
    Value,
    When,
)
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.generics import get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.attachments.models import MediaAsset
from apps.common.permissions import TripResourcePermission
from apps.sharing.models import TripMembership
from apps.accounts.storage import quota_state
from apps.sharing.services import accessible_trips_queryset, can_edit_trip
from apps.timeline.models import TimelineItem
from apps.timeline.serializers import (
    TimelineTodayQuerySerializer,
    TimelineQuerySerializer,
    TimelineReorderSerializer,
    TimelineItemWriteSerializer,
)
from apps.timeline.services.timeline_ordering import get_timeline_queryset

from .models import TripDestination, TripPlace
from .serializers import (
    build_dashboard_response,
    build_globe_response,
    build_map_data_response,
    build_destination_candidates,
    build_overview_response,
    TripDestinationSerializer,
    MapsUrlVerificationSerializer,
    TripPlaceSerializer,
    TripSerializer,
    build_summary_response,
    build_timeline_response,
)
from .services.calendar_export import (
    build_trip_calendar,
    build_trip_calendar_filename,
)
from .services.search import search_trips
from .services.weather import build_trip_weather


def count_on_trip(model):
    """How many rows of `model` a trip has, counted by themselves.

    Counting several relations in one join multiplies them first: 50 plans and
    500 photos are 25,000 rows to sort through, on every request about a trip.
    """
    rows = model.objects.filter(trip=OuterRef("pk")).order_by().values("trip")
    return Coalesce(
        Subquery(rows.annotate(total=Count("pk")).values("total")),
        0,
        output_field=IntegerField(),
    )


class TripViewSet(viewsets.ModelViewSet):
    serializer_class = TripSerializer
    permission_classes = [IsAuthenticated, TripResourcePermission]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["title", "description", "main_location"]
    ordering_fields = ["start_date", "created_at"]
    ordering = []

    def get_queryset(self):
        today = timezone.localdate()
        current_memberships = Prefetch(
            "memberships",
            queryset=TripMembership.objects.filter(user=self.request.user),
            to_attr="current_user_memberships",
        )
        queryset = (
            accessible_trips_queryset(self.request.user)
            .annotate(
                items_count=count_on_trip(TimelineItem),
                media_count=count_on_trip(MediaAsset),
                # People other than the owner. Annotated beside the others so
                # the trips list does not gain a query per row for it.
                collaborator_count=count_on_trip(TripMembership),
                trip_order_priority=Case(
                    When(start_date__isnull=True, end_date__isnull=True, then=Value(3)),
                    When(start_date__gt=today, then=Value(1)),
                    When(end_date__lt=today, then=Value(2)),
                    default=Value(0),
                    output_field=IntegerField(),
                ),
                upcoming_order_date=Case(
                    When(start_date__gt=today, then=F("start_date")),
                    default=Value(None),
                    output_field=DateField(),
                ),
                completed_order_date=Case(
                    When(end_date__lt=today, then=F("end_date")),
                    default=Value(None),
                    output_field=DateField(),
                ),
            )
            .select_related("owner")
            .prefetch_related(current_memberships)
            .order_by(
                "trip_order_priority",
                F("upcoming_order_date").asc(nulls_last=True),
                F("completed_order_date").desc(nulls_last=True),
                F("start_date").desc(nulls_last=True),
                F("created_at").desc(),
            )
        )
        status_filter = self.request.query_params.get("status")

        if status_filter == "draft":
            queryset = queryset.filter(start_date__isnull=True, end_date__isnull=True)
        elif status_filter == "upcoming":
            queryset = queryset.filter(
                Q(end_date__gte=today)
                | Q(start_date__gte=today)
                | Q(start_date__isnull=True, end_date__isnull=True)
            )
        elif status_filter == "past":
            queryset = queryset.filter(
                Q(end_date__lt=today) | Q(end_date__isnull=True, start_date__lt=today)
            )

        return queryset

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)

    @action(detail=False, methods=["get"], url_path="search")
    def search(self, request):
        """Bookings and trips matching `q` across every trip the user can open."""
        return Response(search_trips(request.user, request.query_params.get("q", "")))

    @action(detail=False, methods=["get"], url_path="globe")
    def globe(self, request):
        trips = self.filter_queryset(
            self.get_queryset().prefetch_related("destinations__place")
        )
        return Response(build_globe_response(trips, request=request))

    @action(detail=True, methods=["get", "post"], url_path="timeline")
    def timeline(self, request, pk=None):
        trip = self.get_object()

        if request.method.lower() == "get":
            query_serializer = TimelineQuerySerializer(data=request.query_params)
            query_serializer.is_valid(raise_exception=True)
            query_data = query_serializer.validated_data
            return Response(
                build_timeline_response(
                    trip,
                    request=request,
                    timeline_filters=query_data,
                    view_mode=query_data.get("view", "chronological"),
                )
            )

        serializer = TimelineItemWriteSerializer(
            data=request.data, context={"request": request, "trip": trip}
        )
        serializer.is_valid(raise_exception=True)
        manual_order = serializer.validated_data.get("manual_order")
        if manual_order is None:
            highest_manual_order = trip.timeline_items.aggregate(
                max_manual_order=Max("manual_order")
            )["max_manual_order"]
            manual_order = (
                0 if highest_manual_order is None else highest_manual_order + 1
            )

        item = serializer.save(trip=trip, manual_order=manual_order)
        return Response(
            serializer.to_representation(item),
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["post"], url_path="timeline/reorder")
    def reorder_timeline(self, request, pk=None):
        trip = self.get_object()
        serializer = TimelineReorderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        ordered_ids = serializer.validated_data["item_ids"]
        if trip.timeline_items.count() != len(ordered_ids):
            return Response(
                {"detail": "Send the full trip item list when saving manual order."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        items = {
            item.id: item
            for item in TimelineItem.objects.filter(trip=trip, id__in=ordered_ids)
        }

        if len(items) != len(ordered_ids):
            return Response(
                {"detail": "The reorder request included items outside this trip."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        for index, item_id in enumerate(ordered_ids):
            item = items[item_id]
            if item.manual_order != index:
                item.manual_order = index
                item.save(update_fields=["manual_order", "updated_at"])

        return Response(
            build_timeline_response(
                trip,
                request=request,
                view_mode="manual",
            )
        )

    @action(detail=True, methods=["get"], url_path="storage")
    def storage(self, request, pk=None):
        """What this trip may hold and what it has used.

        Its own endpoint rather than a field on TripSerializer: that serializer
        backs the trip list, and a per-row SUM over media would be paid on
        every trip every time the library is opened, to answer a question only
        the memories page asks.
        """
        trip = self.get_object()
        state = quota_state(trip)
        return Response(
            {
                "plan": state.plan,
                "trip": {
                    "used_bytes": state.trip_used_bytes,
                    "allowance_bytes": state.trip_allowance_bytes,
                    "remaining_bytes": state.trip_remaining_bytes,
                },
                "account": {
                    "used_bytes": state.account_used_bytes,
                    "allowance_bytes": state.account_allowance_bytes,
                    "remaining_bytes": state.account_remaining_bytes,
                },
                # What an upload can actually use: the tighter of the two, so
                # the client never has to work out which limit binds.
                "remaining_bytes": state.remaining_bytes,
                "is_over": state.is_over,
                "can_upload": can_edit_trip(request.user, trip),
            }
        )

    @action(detail=True, methods=["get"], url_path="summary")
    def summary(self, request, pk=None):
        trip = self.get_object()
        return Response(build_summary_response(trip))

    @action(detail=True, methods=["get"], url_path="overview")
    def overview(self, request, pk=None):
        trip = self.get_object()
        return Response(build_overview_response(trip, request=request))

    @action(detail=True, methods=["get"], url_path="map-data")
    def map_data(self, request, pk=None):
        trip = self.get_object()
        return Response(build_map_data_response(trip, request=request))

    @action(detail=True, methods=["get"], url_path="destination-candidates")
    def destination_candidates(self, request, pk=None):
        trip = self.get_object()
        return Response(build_destination_candidates(trip))

    @action(detail=True, methods=["get"], url_path="dashboard")
    def dashboard(self, request, pk=None):
        trip = self.get_object()
        query_serializer = TimelineTodayQuerySerializer(data=request.query_params)
        query_serializer.is_valid(raise_exception=True)
        return Response(
            build_dashboard_response(
                trip,
                target_date=query_serializer.validated_data.get("date"),
                timezone_name=query_serializer.validated_data.get("timezone"),
                request=request,
            )
        )

    @action(detail=True, methods=["get"], url_path="weather")
    def weather(self, request, pk=None):
        trip = self.get_object()
        return Response(build_trip_weather(trip))

    @action(detail=True, methods=["get", "post"], url_path="destinations")
    def destinations(self, request, pk=None):
        trip = self.get_object()
        if request.method.lower() == "get":
            serializer = TripDestinationSerializer(
                trip.destinations.select_related("place").all(),
                many=True,
                context={"request": request, "trip": trip},
            )
            return Response(serializer.data)

        serializer = TripDestinationSerializer(
            data=request.data,
            context={"request": request, "trip": trip},
        )
        serializer.is_valid(raise_exception=True)
        destination = serializer.save()
        return Response(
            TripDestinationSerializer(
                destination,
                context={"request": request, "trip": trip},
            ).data,
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=True,
        methods=["get", "patch", "delete"],
        url_path=r"destinations/(?P<destination_id>[0-9a-f-]+)",
    )
    def destination_detail(self, request, pk=None, destination_id=None):
        trip = self.get_object()
        destination = get_object_or_404(
            TripDestination.objects.select_related("place"),
            id=destination_id,
            trip=trip,
        )
        if request.method.lower() == "delete":
            destination.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        if request.method.lower() == "patch":
            serializer = TripDestinationSerializer(
                destination,
                data=request.data,
                partial=True,
                context={"request": request, "trip": trip},
            )
            serializer.is_valid(raise_exception=True)
            destination = serializer.save()
        return Response(
            TripDestinationSerializer(
                destination,
                context={"request": request, "trip": trip},
            ).data
        )

    @action(detail=True, methods=["get", "post"], url_path="places")
    def places(self, request, pk=None):
        trip = self.get_object()
        if request.method.lower() == "get":
            serializer = TripPlaceSerializer(
                trip.trip_places.select_related("place").all(),
                many=True,
                context={"request": request, "trip": trip},
            )
            return Response(serializer.data)

        serializer = TripPlaceSerializer(
            data=request.data,
            context={"request": request, "trip": trip},
        )
        serializer.is_valid(raise_exception=True)
        trip_place = serializer.save()
        return Response(
            TripPlaceSerializer(
                trip_place,
                context={"request": request, "trip": trip},
            ).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["post"], url_path="places/verify-url")
    def verify_place_url(self, request, pk=None):
        self.get_object()
        serializer = MapsUrlVerificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.resolve())

    @action(
        detail=True,
        methods=["get", "patch", "delete"],
        url_path=r"places/(?P<trip_place_id>[0-9a-f-]+)",
    )
    def place_detail(self, request, pk=None, trip_place_id=None):
        trip = self.get_object()
        trip_place = get_object_or_404(
            TripPlace.objects.select_related("place"),
            id=trip_place_id,
            trip=trip,
        )
        if request.method.lower() == "delete":
            trip_place.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        if request.method.lower() == "patch":
            serializer = TripPlaceSerializer(
                trip_place,
                data=request.data,
                partial=True,
                context={"request": request, "trip": trip},
            )
            serializer.is_valid(raise_exception=True)
            trip_place = serializer.save()
        return Response(
            TripPlaceSerializer(
                trip_place,
                context={"request": request, "trip": trip},
            ).data
        )

    @action(detail=True, methods=["get"], url_path="calendar")
    def calendar(self, request, pk=None):
        trip = self.get_object()
        items = list(get_timeline_queryset(trip.timeline_items.select_related("trip")))
        calendar = build_trip_calendar(trip, items)
        response = HttpResponse(calendar, content_type="text/calendar; charset=utf-8")
        response["Content-Disposition"] = (
            f'attachment; filename="{build_trip_calendar_filename(trip)}"'
        )
        return response
