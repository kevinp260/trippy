"""Handing a shared trip to one of its editors.

A trip more than one person can edit is a shared workspace, so an owner leaving
passes it on rather than destroying it. The Terms say so at section 7, which is
what makes keeping the departing user's contributions legitimate rather than a
surprise.

Two things make this more than a one-line owner swap.

`MediaAsset.owner` cascades from the user. Reassign only `Trip.owner` and the
departing account still takes every photo it uploaded with it, after the
transfer looked like it worked.

Places are keyed to the trip's owner. `resolve_owner_place` creates them with
`owner=trip.owner`, and both `_validate_place_ownership` and
`MediaAssetSerializer.validate` refuse a place whose owner is not the trip's.
Change the owner without moving the places and the trip still reads correctly
but rejects every edit that touches a location.
"""

from django.db import transaction

from apps.attachments.models import MediaAsset
from apps.sharing.models import TripMembership
from apps.timeline.models import TimelineItem, TimelinePlan, TravelLeg
from apps.trips.models import Place, TripDestination, TripPlace


# Every column that can point at a Place, by the model that holds it. Kept in
# one list because missing one leaves a dangling reference that only shows up
# as a validation error on some later edit.
PLACE_REFERENCES = (
    (TripPlace, ("place",)),
    (TripDestination, ("place",)),
    (TimelinePlan, ("place", "origin_place", "destination_place")),
    (TimelineItem, ("place", "origin_place", "destination_place")),
    (TravelLeg, ("origin_place", "destination_place")),
    (MediaAsset, ("place",)),
)

# The fields above that live on a model reachable from a trip through a plan
# rather than directly.
TRIP_FILTERS = {
    TripPlace: "trip",
    TripDestination: "trip",
    TimelinePlan: "trip",
    TimelineItem: "trip",
    TravelLeg: "plan__trip",
    MediaAsset: "trip",
}


def successor_for(trip):
    """The editor who inherits, or None when nobody can.

    Oldest editor membership wins. Readers are not candidates however many
    there are: they were never able to change the trip, so making one of them
    responsible for it would be a promotion nobody asked for.
    """
    membership = (
        TripMembership.objects.filter(trip=trip, role=TripMembership.Role.EDITOR)
        .exclude(user=trip.owner)
        .order_by("created_at")
        .first()
    )
    return membership.user if membership else None


def places_referenced_by(trip):
    """Every place this trip points at, from any of its tables."""
    ids = set()
    for model, fields in PLACE_REFERENCES:
        trip_filter = TRIP_FILTERS[model]
        for field in fields:
            ids.update(
                model.objects.filter(**{trip_filter: trip})
                .exclude(**{f"{field}__isnull": True})
                .values_list(f"{field}_id", flat=True)
            )
    return Place.objects.filter(id__in=ids)


def _repoint(trip, old_place, new_place):
    for model, fields in PLACE_REFERENCES:
        trip_filter = TRIP_FILTERS[model]
        for field in fields:
            model.objects.filter(
                **{trip_filter: trip, f"{field}_id": old_place.id}
            ).update(**{field: new_place})


def _referenced_elsewhere(trip, place):
    """Is this place used by anything outside this trip?"""
    for model, fields in PLACE_REFERENCES:
        trip_filter = TRIP_FILTERS[model]
        for field in fields:
            if (
                model.objects.filter(**{f"{field}_id": place.id})
                .exclude(**{trip_filter: trip})
                .exists()
            ):
                return True
    return False


def _copy_place(place, new_owner):
    copy = Place.objects.get(pk=place.pk)
    copy.pk = None
    copy.id = None
    copy.owner = new_owner
    copy.save()
    return copy


def transfer_places(trip, new_owner):
    """Move the trip's places to its new owner, one of three ways.

    Merge when the recipient already has the same provider place — reassigning
    would break `unique_owner_provider_place`. Reassign when only this trip
    uses it. Copy when another trip still needs the original.
    """
    for place in places_referenced_by(trip):
        if place.owner_id == new_owner.pk:
            continue

        if place.provider_place_id:
            existing = Place.objects.filter(
                owner=new_owner,
                provider=place.provider,
                provider_place_id=place.provider_place_id,
            ).first()
            if existing is not None:
                _repoint(trip, place, existing)
                TripPlace.objects.filter(trip=trip, place=place).delete()
                continue

        if _referenced_elsewhere(trip, place):
            _repoint(trip, place, _copy_place(place, new_owner))
            continue

        place.owner = new_owner
        place.save(update_fields=("owner", "updated_at"))


@transaction.atomic
def transfer_trip(trip, new_owner):
    """Give the trip to `new_owner`, intact.

    Media ownership moves with `.update()`, which fires no signals — nothing
    here should touch a file.

    `MediaAsset.uploaded_by` is deliberately left alone. Only custody changes
    hands here; who added a photo is a fact about the past and reassigning it
    would credit the recipient for work they did not do. That distinction is the
    entire reason the field exists separately from `owner` — see the model.
    """
    previous_owner_id = trip.owner_id
    trip.owner = new_owner
    trip.save(update_fields=("owner", "updated_at"))

    MediaAsset.objects.filter(trip=trip).update(owner=new_owner)
    transfer_places(trip, new_owner)

    # The new owner does not also need a membership, and the person leaving
    # keeps nothing on a trip they no longer own.
    TripMembership.objects.filter(trip=trip, user__in=(new_owner.pk, previous_owner_id)).delete()
    return trip
