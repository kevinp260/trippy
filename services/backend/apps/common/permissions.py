from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.sharing.models import TripMembership
from apps.sharing.services import can_edit_trip, can_view_trip


def resolve_trip_from_object(obj):
    if hasattr(obj, "trip"):
        return obj.trip
    if hasattr(obj, "plan") and obj.plan is not None:
        return obj.plan.trip
    if hasattr(obj, "timeline_item") and obj.timeline_item is not None:
        return obj.timeline_item.trip
    if hasattr(obj, "owner_id"):
        return obj
    return None


class TripResourcePermission(BasePermission):
    """
    Safe methods are available to any trip collaborator.
    Mutating methods require the owner or an editor membership.
    """

    def has_object_permission(self, request, view, obj):
        trip = resolve_trip_from_object(obj)
        if trip is None:
            return False

        if request.method in SAFE_METHODS:
            return can_view_trip(request.user, trip)

        return can_edit_trip(request.user, trip)


class TripOwnerPermission(BasePermission):
    def has_object_permission(self, request, view, obj):
        trip = resolve_trip_from_object(obj)
        return bool(trip and trip.owner_id == request.user.id)


OWNER_ROLE = "owner"
EDITOR_ROLE = TripMembership.Role.EDITOR
READER_ROLE = TripMembership.Role.READER
