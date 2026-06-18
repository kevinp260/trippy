from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    ChecklistItemCreateView,
    ChecklistItemDetailView,
    TimelinePlanLinkCreateView,
    TimelinePlanViewSet,
    TripTimelinePlanListCreateView,
    TimelineItemLinkCreateView,
    TimelineItemLinkDetailView,
    TimelineItemViewSet,
)

router = DefaultRouter()
router.register("timeline-items", TimelineItemViewSet, basename="timeline-item")
router.register("timeline-plans", TimelinePlanViewSet, basename="timeline-plan")

urlpatterns = [
    *router.urls,
    path(
        "timeline-items/<uuid:item_id>/links/",
        TimelineItemLinkCreateView.as_view(),
        name="timeline-item-link-create",
    ),
    path(
        "timeline-plans/<uuid:plan_id>/links/",
        TimelinePlanLinkCreateView.as_view(),
        name="timeline-plan-link-create",
    ),
    path(
        "trips/<uuid:trip_id>/plans/",
        TripTimelinePlanListCreateView.as_view(),
        name="trip-timeline-plan-list-create",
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
