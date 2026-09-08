import hashlib

from django.conf import settings
from django.db import models, transaction
from django.http import FileResponse
from rest_framework import generics, status
from rest_framework.exceptions import APIException, PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.common.permissions import TripResourcePermission
from apps.sharing.services import accessible_trips_queryset, can_edit_trip
from apps.timeline.models import TimelineItem, TimelinePlan
from apps.trips.models import Trip

from apps.accounts.storage import quota_state

from .models import MediaAsset, TimelineItemAttachment
from .serializers import (
    MediaAssetSerializer,
    StorageQuotaExceeded,
    TimelineItemAttachmentSerializer,
)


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
        ).select_related("trip", "place", "owner", "uploaded_by")
        place_id = self.request.query_params.get("place")
        media_type = self.request.query_params.get("media_type")
        if place_id:
            queryset = queryset.filter(place_id=place_id)
        if media_type in MediaAsset.MediaType.values:
            queryset = queryset.filter(media_type=media_type)
        return queryset

    def list(self, request, *args, **kwargs):
        """Answer 304 when the client already has this exact list.

        The body is a page of metadata rather than the files themselves, so it
        is small — but it is fetched on every visit to the page, and most visits
        find nothing new. A conditional request turns those into an empty
        response.

        `no-cache` rather than a max-age: always ask, but expect to be told
        nothing has changed. A stale gallery is worse than a round trip.
        """
        queryset = self.filter_queryset(self.get_queryset())
        etag = self._list_etag(queryset, request)
        headers = {"ETag": etag, "Cache-Control": "private, no-cache"}

        if request.headers.get("If-None-Match") == etag:
            return Response(status=status.HTTP_304_NOT_MODIFIED, headers=headers)

        response = super().list(request, *args, **kwargs)
        for header, value in headers.items():
            response[header] = value
        return response

    def _list_etag(self, queryset, request):
        """What this list is, cheaply.

        The newest `updated_at` plus the row count: an edit moves the first, an
        upload or a delete moves the second, and one aggregate query answers
        both. The query string is folded in because it selects which rows are
        being described — a place filter and no filter are different lists at
        the same URL path.
        """
        state = queryset.aggregate(
            latest=models.Max("updated_at"), total=models.Count("id")
        )
        latest = state["latest"].timestamp() if state["latest"] else 0
        raw = f"{latest}:{state['total']}:{request.META.get('QUERY_STRING', '')}"
        return f'"{hashlib.sha256(raw.encode()).hexdigest()[:32]}"'

    def perform_create(self, serializer):
        trip = self.get_trip()
        if not can_edit_trip(self.request.user, trip):
            raise PermissionDenied("You do not have permission to edit this trip.")

        # The serializer already checked the quota, but two uploads landing
        # together both read the same pre-upload total and both pass it. Lock
        # the trip row so the check and the write are one step: the second
        # upload then sees the first one's bytes and is refused.
        #
        # Locking the trip, not the media rows, because the rows being counted
        # do not exist yet — there is nothing to lock until one is written.
        with transaction.atomic():
            locked_trip = Trip.objects.select_for_update().get(pk=trip.pk)
            upload = serializer.validated_data.get("file")
            if upload is not None:
                rejection = quota_state(locked_trip).rejection_for(upload.size)
                if rejection is not None:
                    raise StorageQuotaExceeded(rejection)
            serializer.save(trip=locked_trip, owner=self.request.user)


class MediaAssetDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = MediaAssetSerializer
    permission_classes = [IsAuthenticated, TripResourcePermission]
    lookup_url_kwarg = "media_id"

    def get_queryset(self):
        return MediaAsset.objects.filter(
            trip__in=accessible_trips_queryset(self.request.user)
        ).select_related("trip", "place", "owner", "uploaded_by")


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
        # Same toggle the attachment download has used all along: the viewer
        # renders the response inline, the download button asks for it as a
        # file. One endpoint, so permissions are checked in exactly one place.
        download = request.query_params.get("download") == "1"
        response = FileResponse(media.file.open("rb"), as_attachment=download)
        response["Content-Type"] = media.content_type
        response["Content-Length"] = media.size_bytes
        disposition = "attachment" if download else "inline"
        response["Content-Disposition"] = (
            f'{disposition}; filename="{media.original_filename}"'
        )
        # The bytes behind this URL cannot change — a media file cannot be
        # replaced and the storage key is this asset's UUID — so a browser that
        # has it never needs it again. `no-store` used to forbid keeping it at
        # all, which meant every thumbnail on a memories page was downloaded in
        # full on every visit. `private` keeps it out of shared caches.
        response["Cache-Control"] = (
            f"private, max-age={settings.MEDIA_CACHE_MAX_AGE_SECONDS}, immutable"
        )
        return response
