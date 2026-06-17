from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    ChecklistItemCreateView,
    ChecklistItemDetailView,
    TimelineItemLinkCreateView,
    TimelineItemLinkDetailView,
    TimelineItemViewSet,
)

router = DefaultRouter()
router.register("timeline-items", TimelineItemViewSet, basename="timeline-item")

urlpatterns = [
    *router.urls,
    path(
        "timeline-items/<uuid:item_id>/links/",
        TimelineItemLinkCreateView.as_view(),
        name="timeline-item-link-create",
    ),
    path("links/<uuid:link_id>/", TimelineItemLinkDetailView.as_view(), name="link-detail"),
    path(
        "timeline-items/<uuid:item_id>/checklist/",
        ChecklistItemCreateView.as_view(),
        name="timeline-item-checklist-create",
    ),
    path(
        "checklist/<uuid:checklist_id>/",
        ChecklistItemDetailView.as_view(),
        name="checklist-detail",
    ),
]
