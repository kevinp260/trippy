from django.utils import timezone
from django.db.models import Q

from apps.trips.models import Trip

from .models import TripMembership


OWNER_ROLE = "owner"
WRITE_ROLES = {OWNER_ROLE, TripMembership.Role.EDITOR}


def accessible_trips_queryset(user):
    return Trip.objects.filter(Q(owner=user) | Q(memberships__user=user)).distinct()


def editable_trips_queryset(user):
    return Trip.objects.filter(
        Q(owner=user)
        | Q(
            memberships__user=user,
            memberships__role=TripMembership.Role.EDITOR,
        )
    ).distinct()


def trip_role_for_user(user, trip):
    if not getattr(user, "is_authenticated", False):
        return None

    if trip.owner_id == user.id:
        return OWNER_ROLE

    memberships = getattr(trip, "current_user_memberships", None)
    if memberships is not None:
        membership = memberships[0] if memberships else None
        return getattr(membership, "role", None)

    membership = trip.memberships.filter(user=user).only("role").first()
    return membership.role if membership else None


def can_view_trip(user, trip):
    return trip_role_for_user(user, trip) is not None


def can_edit_trip(user, trip):
    return trip_role_for_user(user, trip) in WRITE_ROLES


def sync_trip_visibility(trip):
    has_sharing = trip.memberships.exists() or trip.share_links.filter(
        is_active=True,
        expires_at__gt=timezone.now(),
    ).exists()
    next_visibility = Trip.Visibility.SHARED if has_sharing else Trip.Visibility.PRIVATE

    if trip.visibility != next_visibility:
        trip.visibility = next_visibility
        trip.save(update_fields=("visibility", "updated_at"))

    return trip
