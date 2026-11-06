"""Search across every trip a person can open, down to the bookings inside them.

The top bar used to match only trip titles, main locations and destinations,
so a booking reference ("W6K2QX"), a provider ("Renfe") or a place ("Prado")
found nothing. This looks inside plans (and the few items stored before plans
existed) as well, and says which field matched so the result can show why.

Access is the trip list's own: `accessible_trips_queryset`, so an owner, an
editor and a reader find the bookings of trips they can open, and nothing else.
"""

from __future__ import annotations

from django.db.models import Q, Value
from django.db.models.functions import Replace, Upper

from apps.sharing.services import accessible_trips_queryset
from apps.timeline.models import TimelineItem, TimelinePlan
from apps.timeline.services.hotel_windows import item_next_anchor
from apps.timeline.services.transfer_labels import ENDPOINT_PREFETCH, ENDPOINT_RELATIONS

MIN_QUERY_LENGTH = 2
RESULTS_PER_TRIP = 8
RESULTS_TOTAL = 30

# How strongly a field says "this is the booking you meant", best first.
FIELD_RANK = {"reference": 0, "provider": 1, "title": 2, "place": 3}


def _compact(value: str | None) -> str:
    """A reference as people type it: no spaces, any case ("w6 4421" = "W64421")."""
    return "".join((value or "").split()).upper()


def _place_match(prefix: str, query: str) -> Q:
    return (
        Q(**{f"{prefix}__name__icontains": query})
        | Q(**{f"{prefix}__address__icontains": query})
        | Q(**{f"{prefix}__locality_name__icontains": query})
        | Q(**{f"{prefix}__provider_locality_name__icontains": query})
    )


def _place_texts(place) -> list[str]:
    if place is None:
        return []
    return [
        text
        for text in (place.name, place.address, place.locality_name, place.provider_locality_name)
        if text
    ]


def _first_hit(query: str, texts) -> str | None:
    needle = query.lower()
    return next((text for text in texts if text and needle in text.lower()), None)


def _why(plan_or_item, legs, occurrences, query: str) -> tuple[str, str] | None:
    """Which field matched, and the text to show for it."""
    compact = _compact(query)
    references = [plan_or_item.reference_code, *(leg.reference_code for leg in legs)]
    for reference in references:
        if reference and compact and compact in _compact(reference):
            return "reference", reference
    providers = [plan_or_item.provider_name, *(leg.provider_name for leg in legs)]
    hit = _first_hit(query, providers)
    if hit:
        return "provider", hit
    titles = [plan_or_item.display_title, *(occurrence.title for occurrence in occurrences)]
    hit = _first_hit(query, titles)
    if hit:
        return "title", hit
    places = [
        getattr(plan_or_item, "location_name", None),
        getattr(plan_or_item, "address", None),
        getattr(plan_or_item, "origin_name", None),
        getattr(plan_or_item, "destination_name", None),
        *_place_texts(getattr(plan_or_item, "place", None)),
        *_place_texts(getattr(plan_or_item, "origin_place", None)),
        *_place_texts(getattr(plan_or_item, "destination_place", None)),
    ]
    for leg in legs:
        places += [leg.origin_name, leg.destination_name, leg.depart_location_name, leg.arrive_location_name]
        places += _place_texts(leg.origin_place) + _place_texts(leg.destination_place)
    hit = _first_hit(query, places)
    if hit:
        return "place", hit
    return None


def _result(trip, plan_id, item, kind, title, why) -> dict:
    anchor = item_next_anchor(item) if item is not None else None
    return {
        "plan_id": str(plan_id) if plan_id else None,
        "item_id": str(item.id) if item is not None else None,
        "type": kind,
        "title": title,
        "matched_field": why[0],
        "matched_value": why[1],
        "at": anchor.isoformat() if anchor else None,
        "_rank": FIELD_RANK[why[0]],
        "_trip": trip,
    }


def search_trips(user, raw_query: str) -> dict:
    query = (raw_query or "").strip()
    if len(query) < MIN_QUERY_LENGTH:
        return {"query": query, "groups": [], "truncated": False}

    trips = accessible_trips_queryset(user)
    compact = _compact(query)

    plan_filter = (
        Q(title_override__icontains=query)
        | Q(provider_name__icontains=query)
        | Q(location_name__icontains=query)
        | Q(address__icontains=query)
        | Q(origin_name__icontains=query)
        | Q(destination_name__icontains=query)
        | _place_match("place", query)
        | _place_match("origin_place", query)
        | _place_match("destination_place", query)
        | Q(legs__provider_name__icontains=query)
        | Q(legs__origin_name__icontains=query)
        | Q(legs__destination_name__icontains=query)
        | Q(legs__depart_location_name__icontains=query)
        | Q(legs__arrive_location_name__icontains=query)
        | _place_match("legs__origin_place", query)
        | _place_match("legs__destination_place", query)
        # Generated titles ("Tirana to Valencia flight") live on the moments.
        | Q(timeline_items__title__icontains=query)
    )
    if compact:
        plan_filter |= Q(ref_compact__contains=compact) | Q(leg_ref_compact__contains=compact)

    plans = (
        TimelinePlan.objects.filter(trip__in=trips)
        .annotate(
            ref_compact=Replace(Upper("reference_code"), Value(" "), Value("")),
            leg_ref_compact=Replace(Upper("legs__reference_code"), Value(" "), Value("")),
        )
        .filter(plan_filter)
        .select_related("trip", *ENDPOINT_RELATIONS)
        .prefetch_related(
            *ENDPOINT_PREFETCH,
            "legs__origin_place",
            "legs__destination_place",
            "timeline_items",
        )
        .distinct()
    )

    item_filter = (
        Q(title__icontains=query)
        | Q(title_override__icontains=query)
        | Q(provider_name__icontains=query)
        | Q(location_name__icontains=query)
        | Q(address__icontains=query)
        | Q(origin_name__icontains=query)
        | Q(destination_name__icontains=query)
        | _place_match("place", query)
        | _place_match("origin_place", query)
        | _place_match("destination_place", query)
    )
    if compact:
        item_filter |= Q(ref_compact__contains=compact)
    legacy_items = (
        TimelineItem.objects.filter(trip__in=trips, plan__isnull=True)
        .annotate(ref_compact=Replace(Upper("reference_code"), Value(" "), Value("")))
        .filter(item_filter)
        .select_related("trip", *ENDPOINT_RELATIONS)
        .distinct()
    )

    results = []
    for plan in plans:
        legs = sorted(plan.legs.all(), key=lambda leg: leg.sequence)
        occurrences = sorted(plan.timeline_items.all(), key=lambda item: item.sequence)
        why = _why(plan, legs, occurrences, query)
        if why is None:
            continue
        first = occurrences[0] if occurrences else None
        results.append(_result(plan.trip, plan.id, first, plan.type, plan.display_title, why))
    for item in legacy_items:
        why = _why(item, [], [], query)
        if why is not None:
            results.append(_result(item.trip, None, item, item.type, item.display_title, why))

    matched_trips = {
        trip.id: trip
        for trip in trips.filter(
            Q(title__icontains=query)
            | Q(main_location__icontains=query)
            | Q(destinations__label__icontains=query)
        ).distinct()
    }

    groups: dict = {}
    for result in sorted(results, key=lambda entry: (entry["_rank"], entry["at"] or "")):
        trip = result.pop("_trip")
        result.pop("_rank")
        group = groups.setdefault(trip.id, {"trip": trip, "results": [], "best": None})
        group["results"].append(result)
        if group["best"] is None:
            group["best"] = FIELD_RANK[result["matched_field"]]
    for trip_id, trip in matched_trips.items():
        groups.setdefault(trip_id, {"trip": trip, "results": [], "best": None})

    # Trips whose bookings matched best come first; then nearer trips.
    ordered = sorted(
        groups.values(),
        key=lambda group: (
            group["best"] if group["best"] is not None else len(FIELD_RANK),
            -(group["trip"].start_date.toordinal() if group["trip"].start_date else 0),
        ),
    )

    total = 0
    truncated = False
    payload = []
    for group in ordered:
        room = max(0, min(RESULTS_PER_TRIP, RESULTS_TOTAL - total))
        shown = group["results"][:room]
        truncated = truncated or len(shown) < len(group["results"])
        total += len(shown)
        trip = group["trip"]
        payload.append(
            {
                "trip": {
                    "id": str(trip.id),
                    "title": trip.title,
                    "main_location": trip.main_location,
                    "start_date": trip.start_date,
                    "end_date": trip.end_date,
                },
                "trip_matched": trip.id in matched_trips,
                "results": shown,
            }
        )
    return {"query": query, "groups": payload, "truncated": truncated}
