from django.db import models
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.common.permissions import TripResourcePermission
from apps.sharing.services import accessible_trips_queryset, can_edit_trip

from .models import ChecklistItem, TimelineItem, TimelineItemLink, TimelinePlan
from .serializers import (
    ChecklistItemSerializer,
    TimelinePlanSerializer,
    TimelineTodayQuerySerializer,
    TimelineItemLinkSerializer,
    TimelineItemReadSerializer,
    TimelineItemWriteSerializer,
)
from .services.today import build_today_queryset, resolve_display_timezone
from .services.transfer_labels import (
    ENDPOINT_PREFETCH,
    ENDPOINT_RELATIONS,
    PLAN_LEG_LOADING,
    endpoint_loading,
)


class TimelineItemViewSet(viewsets.GenericViewSet):
    permission_classes = [IsAuthenticated, TripResourcePermission]

    def get_queryset(self):
        return (
            TimelineItem.objects.filter(
                trip__in=accessible_trips_queryset(self.request.user)
            )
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

    def retrieve(self, request, pk=None):
        serializer = TimelineItemReadSerializer(
            self.get_object(), context={"request": request}
        )
        return Response(serializer.data)

    def partial_update(self, request, pk=None):
        item = self.get_object()
        serializer = TimelineItemWriteSerializer(
            item,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        item = serializer.save()
        return Response(serializer.to_representation(item))

    def destroy(self, request, pk=None):
        item = self.get_object()
        item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=["get"], url_path="today")
    def today(self, request):
        serializer = TimelineTodayQuerySerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        target_date = serializer.validated_data.get("date") or timezone.localdate()
        display_timezone = resolve_display_timezone(
            serializer.validated_data.get("timezone")
        )
        items = build_today_queryset(
            self.get_queryset(),
            target_date=target_date,
            display_timezone=display_timezone,
        )
        data = TimelineItemReadSerializer(
            items,
            many=True,
            context={"request": request},
        ).data
        return Response(
            {
                "date": target_date,
                "timezone": str(display_timezone),
                "items": data,
            }
        )


class TimelinePlanViewSet(viewsets.ModelViewSet):
    serializer_class = TimelinePlanSerializer
    permission_classes = [IsAuthenticated, TripResourcePermission]

    def get_queryset(self):
        return (
            TimelinePlan.objects.filter(
                trip__in=accessible_trips_queryset(self.request.user)
            )
            .select_related("trip", *ENDPOINT_RELATIONS)
            .prefetch_related(
                *PLAN_LEG_LOADING,
                "placements__anchor_item",
                "links",
                "attachments",
                "timeline_items__links",
                "timeline_items__attachments",
                "timeline_items__checklist_items",
                "timeline_items__plan__placements__anchor_item",
                *(f"timeline_items__plan__{name}" for name in PLAN_LEG_LOADING),
                *ENDPOINT_PREFETCH,
                *endpoint_loading("timeline_items__"),
            )
        )


class TripTimelinePlanListCreateView(generics.ListCreateAPIView):
    serializer_class = TimelinePlanSerializer
    permission_classes = [IsAuthenticated]

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["trip"] = self.get_trip()
        return context

    def get_trip(self):
        from apps.trips.models import Trip

        return generics.get_object_or_404(
            Trip.objects.filter(
                id=self.kwargs["trip_id"],
                id__in=accessible_trips_queryset(self.request.user).values("id"),
            ),
            id=self.kwargs["trip_id"],
        )

    def get_queryset(self):
        return (
            TimelinePlan.objects.filter(
                trip_id=self.kwargs["trip_id"],
                trip__in=accessible_trips_queryset(self.request.user),
            )
            .select_related("trip", *ENDPOINT_RELATIONS)
            .prefetch_related(
                *PLAN_LEG_LOADING,
                "placements__anchor_item",
                "links",
                "attachments",
                "timeline_items__links",
                "timeline_items__attachments",
                "timeline_items__checklist_items",
                "timeline_items__plan__placements__anchor_item",
                *(f"timeline_items__plan__{name}" for name in PLAN_LEG_LOADING),
                *ENDPOINT_PREFETCH,
                *endpoint_loading("timeline_items__"),
            )
        )

    def perform_create(self, serializer):
        trip = self.get_trip()
        if not can_edit_trip(self.request.user, trip):
            raise PermissionDenied("You do not have permission to edit this trip.")
        manual_order = serializer.validated_data.get("manual_order")
        if manual_order is None:
            highest_manual_order = trip.timeline_plans.aggregate(
                max_manual_order=models.Max("manual_order")
            )["max_manual_order"]
            manual_order = (
                0 if highest_manual_order is None else highest_manual_order + 1
            )
        serializer.save(trip=trip, manual_order=manual_order)


class TimelineItemLinkCreateView(generics.CreateAPIView):
    serializer_class = TimelineItemLinkSerializer
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        item = generics.get_object_or_404(
            TimelineItem.objects.select_related("trip"),
            id=self.kwargs["item_id"],
            trip__in=accessible_trips_queryset(self.request.user),
        )
        if not can_edit_trip(self.request.user, item.trip):
            raise PermissionDenied("You do not have permission to edit this trip.")
        serializer.save(timeline_item=item)


class TimelinePlanLinkCreateView(generics.CreateAPIView):
    serializer_class = TimelineItemLinkSerializer
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        plan = generics.get_object_or_404(
            TimelinePlan.objects.select_related("trip"),
            id=self.kwargs["plan_id"],
            trip__in=accessible_trips_queryset(self.request.user),
        )
        if not can_edit_trip(self.request.user, plan.trip):
            raise PermissionDenied("You do not have permission to edit this trip.")
        serializer.save(plan=plan)


class TimelineItemLinkDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = TimelineItemLinkSerializer
    permission_classes = [IsAuthenticated, TripResourcePermission]
    lookup_url_kwarg = "link_id"

    def get_queryset(self):
        return TimelineItemLink.objects.filter(
            Q(timeline_item__trip__in=accessible_trips_queryset(self.request.user))
            | Q(plan__trip__in=accessible_trips_queryset(self.request.user))
        ).select_related("timeline_item__trip", "plan__trip")


class ChecklistItemCreateView(generics.CreateAPIView):
    serializer_class = ChecklistItemSerializer
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        item = generics.get_object_or_404(
            TimelineItem.objects.select_related("trip"),
            id=self.kwargs["item_id"],
            trip__in=accessible_trips_queryset(self.request.user),
        )
        if not can_edit_trip(self.request.user, item.trip):
            raise PermissionDenied("You do not have permission to edit this trip.")
        serializer.save(timeline_item=item)


class ChecklistItemDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ChecklistItemSerializer
    permission_classes = [IsAuthenticated, TripResourcePermission]
    lookup_url_kwarg = "checklist_id"

    def get_queryset(self):
        return ChecklistItem.objects.filter(
            timeline_item__trip__in=accessible_trips_queryset(self.request.user)
        ).select_related("timeline_item__trip")
