from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.common.permissions import TripResourcePermission
from apps.sharing.services import accessible_trips_queryset, can_edit_trip

from .models import ChecklistItem, TimelineItem, TimelineItemLink
from .serializers import (
    ChecklistItemSerializer,
    TimelineTodayQuerySerializer,
    TimelineItemLinkSerializer,
    TimelineItemReadSerializer,
    TimelineItemWriteSerializer,
)
from .services.today import build_today_queryset, resolve_display_timezone


class TimelineItemViewSet(viewsets.GenericViewSet):
    permission_classes = [IsAuthenticated, TripResourcePermission]

    def get_queryset(self):
        return (
            TimelineItem.objects.filter(trip__in=accessible_trips_queryset(self.request.user))
            .annotate(
                links_count=Count("links", distinct=True),
                attachments_count=Count("attachments", distinct=True),
                checklist_open_count=Count(
                    "checklist_items",
                    filter=Q(checklist_items__is_done=False),
                    distinct=True,
                ),
            )
            .select_related("trip")
            .prefetch_related("links", "checklist_items", "attachments")
        )

    def retrieve(self, request, pk=None):
        serializer = TimelineItemReadSerializer(self.get_object(), context={"request": request})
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


class TimelineItemLinkDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = TimelineItemLinkSerializer
    permission_classes = [IsAuthenticated, TripResourcePermission]
    lookup_url_kwarg = "link_id"

    def get_queryset(self):
        return TimelineItemLink.objects.filter(
            timeline_item__trip__in=accessible_trips_queryset(self.request.user)
        ).select_related("timeline_item__trip")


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
