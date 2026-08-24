from django.db import models
from django.http import FileResponse
from rest_framework import generics
from rest_framework.exceptions import APIException, PermissionDenied
from rest_framework.permissions import IsAuthenticated

from apps.common.permissions import TripResourcePermission
from apps.sharing.services import accessible_trips_queryset, can_edit_trip
from apps.timeline.models import TimelineItem, TimelinePlan
from apps.trips.models import Trip

from .models import MediaAsset, TimelineItemAttachment
from .serializers import MediaAssetSerializer, TimelineItemAttachmentSerializer


class MediaNotReady(APIException):
    status_code = 409
    default_detail = "This media file is still being processed."
    default_code = "media_not_ready"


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


class TripMediaListCreateView(generics.ListCreateAPIView):
    serializer_class = MediaAssetSerializer
    permission_classes = [IsAuthenticated]

    def get_trip(self):
        return generics.get_object_or_404(
            Trip.objects.filter(id__in=accessible_trips_queryset(self.request.user)),
            id=self.kwargs["trip_id"],
        )

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["trip"] = self.get_trip()
        return context

    def get_queryset(self):
        queryset = MediaAsset.objects.filter(
            trip_id=self.kwargs["trip_id"],
            trip__in=accessible_trips_queryset(self.request.user),
        ).select_related("trip", "place", "owner")
        place_id = self.request.query_params.get("place")
        media_type = self.request.query_params.get("media_type")
        if place_id:
            queryset = queryset.filter(place_id=place_id)
        if media_type in MediaAsset.MediaType.values:
            queryset = queryset.filter(media_type=media_type)
        return queryset

    def perform_create(self, serializer):
        trip = self.get_trip()
        if not can_edit_trip(self.request.user, trip):
            raise PermissionDenied("You do not have permission to edit this trip.")
        serializer.save(trip=trip, owner=self.request.user)


class MediaAssetDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = MediaAssetSerializer
    permission_classes = [IsAuthenticated, TripResourcePermission]
    lookup_url_kwarg = "media_id"

    def get_queryset(self):
        return MediaAsset.objects.filter(
            trip__in=accessible_trips_queryset(self.request.user)
        ).select_related("trip", "place", "owner")


class MediaAssetDownloadView(generics.GenericAPIView):
    permission_classes = [IsAuthenticated, TripResourcePermission]
    lookup_url_kwarg = "media_id"

    def get_queryset(self):
        return MediaAsset.objects.filter(
            trip__in=accessible_trips_queryset(self.request.user)
        ).select_related("trip")

    def get(self, request, *args, **kwargs):
        media = self.get_object()
        if media.processing_status != MediaAsset.ProcessingStatus.READY:
            raise MediaNotReady()
        response = FileResponse(media.file.open("rb"), as_attachment=False)
        response["Content-Type"] = media.content_type
        response["Content-Length"] = media.size_bytes
        response["Content-Disposition"] = f'inline; filename="{media.original_filename}"'
        response["Cache-Control"] = "private, no-store"
        return response
