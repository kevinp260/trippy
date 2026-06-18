from django.urls import path

from .views import (
    TimelinePlanAttachmentCreateView,
    TimelineItemAttachmentCreateView,
    TimelineItemAttachmentDeleteView,
    TimelineItemAttachmentDownloadView,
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
]
