from django.http import FileResponse
from django.db import models
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.common.permissions import TripResourcePermission
from apps.sharing.services import accessible_trips_queryset, can_edit_trip
from apps.timeline.models import TimelineItem, TimelinePlan

from .models import TimelineItemAttachment
from .serializers import TimelineItemAttachmentSerializer


class TimelineItemAttachmentCreateView(generics.CreateAPIView):
    serializer_class = TimelineItemAttachmentSerializer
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


class TimelinePlanAttachmentCreateView(generics.CreateAPIView):
    serializer_class = TimelineItemAttachmentSerializer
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


class TimelineItemAttachmentDeleteView(generics.DestroyAPIView):
    permission_classes = [IsAuthenticated, TripResourcePermission]
    lookup_url_kwarg = "attachment_id"

    def get_queryset(self):
        return TimelineItemAttachment.objects.filter(
            models.Q(timeline_item__trip__in=accessible_trips_queryset(self.request.user))
            | models.Q(plan__trip__in=accessible_trips_queryset(self.request.user))
        ).select_related("timeline_item__trip", "plan__trip")


class TimelineItemAttachmentDownloadView(generics.GenericAPIView):
    permission_classes = [IsAuthenticated, TripResourcePermission]
    lookup_url_kwarg = "attachment_id"

    def get_queryset(self):
        return TimelineItemAttachment.objects.filter(
            models.Q(timeline_item__trip__in=accessible_trips_queryset(self.request.user))
            | models.Q(plan__trip__in=accessible_trips_queryset(self.request.user))
        ).select_related("timeline_item__trip", "plan__trip")

    def get(self, request, *args, **kwargs):
        attachment = self.get_object()
        inline = request.query_params.get("inline") == "true"
        response = FileResponse(attachment.file.open("rb"), as_attachment=not inline)
        response["Content-Type"] = attachment.content_type
        response["Content-Length"] = attachment.size_bytes
        disposition = "inline" if inline else "attachment"
        response["Content-Disposition"] = f'{disposition}; filename="{attachment.original_filename}"'
        return response
