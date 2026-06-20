from django.http import HttpResponse
from django.db.models import Count, Max, Prefetch, Q
from django.utils import timezone
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.common.permissions import TripResourcePermission
from apps.sharing.models import TripMembership
from apps.sharing.services import accessible_trips_queryset
from apps.timeline.models import TimelineItem
from apps.timeline.serializers import (
    TimelineQuerySerializer,
    TimelineReorderSerializer,
    TimelineItemWriteSerializer,
)
from apps.timeline.services.timeline_ordering import get_timeline_queryset

from .models import Trip
from .serializers import (
    build_overview_response,
    TripSerializer,
    build_summary_response,
    build_timeline_response,
)
from .services.calendar_export import (
    build_trip_calendar,
    build_trip_calendar_filename,
)


class TripViewSet(viewsets.ModelViewSet):
    serializer_class = TripSerializer
    permission_classes = [IsAuthenticated, TripResourcePermission]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["title", "description", "main_location"]
    ordering_fields = ["start_date", "created_at"]
    ordering = ["start_date", "-created_at"]

    def get_queryset(self):
        current_memberships = Prefetch(
            "memberships",
            queryset=TripMembership.objects.filter(user=self.request.user),
            to_attr="current_user_memberships",
        )
        queryset = (
            accessible_trips_queryset(self.request.user)
            .annotate(items_count=Count("timeline_items", distinct=True))
            .select_related("owner")
            .prefetch_related(current_memberships)
            .order_by(*self.ordering)
        )
        status_filter = self.request.query_params.get("status")
        today = timezone.localdate()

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

    @action(detail=True, methods=["get"], url_path="summary")
    def summary(self, request, pk=None):
        trip = self.get_object()
        return Response(build_summary_response(trip))

    @action(detail=True, methods=["get"], url_path="overview")
    def overview(self, request, pk=None):
        trip = self.get_object()
        return Response(build_overview_response(trip, request=request))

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
