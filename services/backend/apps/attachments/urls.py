from django.urls import path

from .views import (
    MediaAssetDetailView,
    MediaAssetDownloadView,
    MediaAssetPosterView,
    TimelinePlanAttachmentCreateView,
    TimelineItemAttachmentCreateView,
    TimelineItemAttachmentDeleteView,
    TimelineItemAttachmentDownloadView,
    TripMediaListCreateView,
)

urlpatterns = [
    path(
        "timeline-items/<uuid:item_id>/attachments/",
        TimelineItemAttachmentCreateView.as_view(),
        name="attachment-create",
    ),
    path(
        "timeline-plans/<uuid:plan_id>/attachments/",
        TimelinePlanAttachmentCreateView.as_view(),
        name="plan-attachment-create",
    ),
    path(
        "attachments/<uuid:attachment_id>/download/",
        TimelineItemAttachmentDownloadView.as_view(),
        name="attachment-download",
    ),
    path(
        "attachments/<uuid:attachment_id>/",
        TimelineItemAttachmentDeleteView.as_view(),
        name="attachment-delete",
    ),
    path(
        "trips/<uuid:trip_id>/media/",
        TripMediaListCreateView.as_view(),
        name="trip-media-list-create",
    ),
    path(
        "media/<uuid:media_id>/download/",
        MediaAssetDownloadView.as_view(),
        name="media-download",
    ),
    path(
        "media/<uuid:media_id>/poster/",
        MediaAssetPosterView.as_view(),
        name="media-poster",
    ),
    path(
        "media/<uuid:media_id>/",
        MediaAssetDetailView.as_view(),
        name="media-detail",
    ),
]
