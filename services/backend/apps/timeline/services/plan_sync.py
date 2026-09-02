from __future__ import annotations

from apps.timeline.models import TimelineItem, TimelinePlan
from apps.timeline.services.maps import (
    build_google_maps_directions_url,
    build_google_maps_place_url,
)

TRAVEL_TYPES = {
    TimelinePlan.ItemType.FLIGHT,
    TimelinePlan.ItemType.TRAIN,
    TimelinePlan.ItemType.BUS,
}


def _plan_location_values(plan: TimelinePlan):
    place = plan.place
    return {
        "location_name": plan.location_name or (place.name if place else None),
        "address": plan.address or (place.effective_address if place else None),
        "latitude": plan.latitude if plan.latitude is not None else (
            place.effective_latitude if place else None
        ),
        "longitude": plan.longitude if plan.longitude is not None else (
            place.effective_longitude if place else None
        ),
    }


def _plan_maps_url(plan: TimelinePlan):
    if plan.maps_url:
        return plan.maps_url
    return build_google_maps_place_url(plan.place) if plan.place else None


def _apply_common_fields(
    item: TimelineItem, plan: TimelinePlan, *, copy_status: bool = True
) -> None:
    item.trip = plan.trip
    item.type = plan.type
    item.description = plan.description
    item.timezone = plan.timezone
    item.address = plan.address
    item.provider_name = plan.provider_name
    item.reference_code = plan.reference_code
    item.cost_amount = plan.cost_amount
    item.cost_currency = plan.cost_currency
    item.payment_status = plan.payment_status
    if copy_status:
        item.status = plan.status
    item.latitude = plan.latitude
    item.longitude = plan.longitude
    item.place = plan.place
    item.origin_place = plan.origin_place
    item.destination_place = plan.destination_place
    item.origin_item = plan.origin_item
    item.destination_item = plan.destination_item


def _save_occurrence(
    plan: TimelinePlan,
    *,
    kind: str,
    sequence: int,
    preserve_status: bool = False,
    **values,
) -> TimelineItem:
    item, created = TimelineItem.objects.get_or_create(
        plan=plan,
        occurrence_kind=kind,
        sequence=sequence,
        defaults={
            "trip": plan.trip,
            "type": plan.type,
            "title": plan.display_title,
            "manual_order": plan.manual_order + sequence,
        },
    )
    _apply_common_fields(item, plan, copy_status=created or not preserve_status)
    item.manual_order = plan.manual_order + sequence
    for key, value in values.items():
        setattr(item, key, value)
    item.title = item.title_override or item.generated_title or plan.display_title
    item.save()
    return item


def _delete_missing_occurrences(
    plan: TimelinePlan, wanted: set[tuple[str, int]]
) -> None:
    for item in plan.timeline_items.all():
        key = (item.occurrence_kind, item.sequence)
        if key not in wanted:
            item.delete()


def _sync_travel_plan(plan: TimelinePlan) -> None:
    legs = list(plan.legs.all())
    wanted = set()

    if not legs:
        key = (TimelineItem.OccurrenceKind.PLACEHOLDER, 0)
        wanted.add(key)
        _save_occurrence(
            plan,
            kind=key[0],
            sequence=key[1],
            title=plan.display_title,
            title_override=None,
            start_at=plan.start_at,
            end_at=plan.end_at,
            be_there_at=plan.be_there_at,
            location_name=plan.location_name,
            maps_url=plan.maps_url,
            origin_name=plan.origin_name,
            destination_name=plan.destination_name,
        )
        _delete_missing_occurrences(plan, wanted)
        return

    for index, leg in enumerate(legs):
        departure_sequence = index * 2
        arrival_sequence = departure_sequence + 1
        departure_key = (TimelineItem.OccurrenceKind.DEPARTURE, departure_sequence)
        arrival_key = (TimelineItem.OccurrenceKind.ARRIVAL, arrival_sequence)
        wanted.update({departure_key, arrival_key})

        shared = {
            "origin_name": leg.origin_name,
            "destination_name": leg.destination_name,
            "origin_place": leg.origin_place,
            "destination_place": leg.destination_place,
            "provider_name": leg.provider_name or plan.provider_name,
            "reference_code": leg.reference_code or plan.reference_code,
            "timezone": leg.timezone or plan.timezone,
        }

        def endpoint_timezone(place):
            """The zone this end of the leg is actually in.

            A leg spans two zones, so one value for both ends cannot be right.
            The place carries the zone derived from its coordinates; falling
            back to the leg's or the plan's keeps older data working.
            """
            if place is not None and place.timezone:
                return place.timezone
            return shared["timezone"]

        route_url = leg.maps_url or plan.maps_url
        if (
            not route_url
            and leg.origin_place
            and leg.destination_place
            and None
            not in {
                leg.origin_place.effective_latitude,
                leg.origin_place.effective_longitude,
                leg.destination_place.effective_latitude,
                leg.destination_place.effective_longitude,
            }
        ):
            route_url = build_google_maps_directions_url(
                leg.origin_place.effective_latitude,
                leg.origin_place.effective_longitude,
                leg.destination_place.effective_latitude,
                leg.destination_place.effective_longitude,
            )
        _save_occurrence(
            plan,
            kind=departure_key[0],
            sequence=departure_key[1],
            preserve_status=True,
            title="",
            title_override=None,
            start_at=leg.depart_at,
            end_at=None,
            be_there_at=leg.be_there_at,
            location_name=leg.depart_location_name
            or (leg.origin_place.name if leg.origin_place else None)
            or leg.origin_name,
            address=(
                leg.origin_place.effective_address if leg.origin_place else plan.address
            ),
            latitude=(
                leg.origin_place.effective_latitude if leg.origin_place else plan.latitude
            ),
            longitude=(
                leg.origin_place.effective_longitude if leg.origin_place else plan.longitude
            ),
            place=leg.origin_place,
            maps_url=route_url,
            **{**shared, "timezone": endpoint_timezone(leg.origin_place)},
        )
        _save_occurrence(
            plan,
            kind=arrival_key[0],
            sequence=arrival_key[1],
            preserve_status=True,
            title="",
            title_override=None,
            start_at=leg.arrive_at,
            end_at=None,
            be_there_at=None,
            location_name=leg.arrive_location_name
            or (leg.destination_place.name if leg.destination_place else None)
            or leg.destination_name,
            address=(
                leg.destination_place.effective_address
                if leg.destination_place
                else plan.address
            ),
            latitude=(
                leg.destination_place.effective_latitude
                if leg.destination_place
                else plan.latitude
            ),
            longitude=(
                leg.destination_place.effective_longitude
                if leg.destination_place
                else plan.longitude
            ),
            place=leg.destination_place,
            maps_url=route_url,
            **{**shared, "timezone": endpoint_timezone(leg.destination_place)},
        )

    _delete_missing_occurrences(plan, wanted)


def _sync_hotel_plan(plan: TimelinePlan) -> None:
    wanted = {
        (TimelineItem.OccurrenceKind.CHECK_IN, 0),
        (TimelineItem.OccurrenceKind.CHECK_OUT, 1),
    }
    _save_occurrence(
        plan,
        kind=TimelineItem.OccurrenceKind.CHECK_IN,
        sequence=0,
        preserve_status=True,
        title="",
        title_override=None,
        start_at=plan.start_at,
        end_at=None,
        be_there_at=plan.be_there_at,
        **_plan_location_values(plan),
        maps_url=_plan_maps_url(plan),
        origin_name=None,
        destination_name=plan.location_name,
    )
    _save_occurrence(
        plan,
        kind=TimelineItem.OccurrenceKind.CHECK_OUT,
        sequence=1,
        preserve_status=True,
        title="",
        title_override=None,
        start_at=plan.end_at,
        end_at=None,
        be_there_at=None,
        **_plan_location_values(plan),
        maps_url=_plan_maps_url(plan),
        origin_name=plan.location_name,
        destination_name=None,
    )
    _delete_missing_occurrences(plan, wanted)


def _single_occurrence_kind(plan: TimelinePlan) -> str:
    if plan.type == TimelinePlan.ItemType.TRANSPORT:
        return TimelineItem.OccurrenceKind.TRANSFER
    if plan.type == TimelinePlan.ItemType.REMINDER:
        return TimelineItem.OccurrenceKind.REMINDER
    return TimelineItem.OccurrenceKind.EVENT


def _sync_single_plan(plan: TimelinePlan) -> None:
    kind = _single_occurrence_kind(plan)
    wanted = {(kind, 0)}
    _save_occurrence(
        plan,
        kind=kind,
        sequence=0,
        title="",
        title_override=plan.title_override,
        start_at=plan.start_at,
        end_at=plan.end_at,
        be_there_at=plan.be_there_at,
        **_plan_location_values(plan),
        maps_url=_plan_maps_url(plan),
        origin_name=plan.origin_name,
        destination_name=plan.destination_name,
    )
    _delete_missing_occurrences(plan, wanted)


def sync_plan_occurrences(plan: TimelinePlan) -> None:
    # A local copy, prefetched the way the sync helpers below want to read it.
    # The caller keeps its own handle on the same row.
    synced = TimelinePlan.objects.prefetch_related("legs", "timeline_items").get(
        id=plan.id
    )
    if synced.type in TRAVEL_TYPES:
        _sync_travel_plan(synced)
    elif synced.type == TimelinePlan.ItemType.HOTEL:
        _sync_hotel_plan(synced)
    else:
        _sync_single_plan(synced)

    # The occurrences were just rewritten against that copy, so the caller's
    # instance still describes the plan as it was. A request arriving through
    # the viewset carries a prefetched `timeline_items` loaded before this ran,
    # and anything reading it inside the same save sees the old occurrence set.
    #
    # DRF clears that cache itself, but only after `serializer.save()` returns,
    # which is too late for work happening within `update()`. Adding a return
    # leg failed exactly there: placement validation could not see the new
    # occurrences and rejected valid placements as unavailable.
    plan.refresh_from_db()
