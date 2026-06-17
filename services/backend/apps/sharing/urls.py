from django.urls import path

from .views import (
    TripCollaboratorsView,
    TripMembershipDetailView,
    TripShareJoinView,
    TripShareLinkDeleteView,
    TripShareLinkListCreateView,
)

urlpatterns = [
    path(
        "trips/<uuid:trip_id>/share-links/",
        TripShareLinkListCreateView.as_view(),
        name="trip-share-links",
    ),
    path(
        "share-links/<uuid:share_link_id>/",
        TripShareLinkDeleteView.as_view(),
        name="share-link-delete",
    ),
    path(
        "trips/<uuid:trip_id>/members/",
        TripCollaboratorsView.as_view(),
        name="trip-members",
    ),
    path(
        "trips/<uuid:trip_id>/members/<uuid:membership_id>/",
        TripMembershipDetailView.as_view(),
        name="trip-member-detail",
    ),
    path("share/<uuid:token>/join/", TripShareJoinView.as_view(), name="share-join"),
]
