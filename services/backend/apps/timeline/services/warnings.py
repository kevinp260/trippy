from collections import Counter

from django.utils import timezone

from .hotel_windows import item_current_anchor, item_next_anchor, hotel_fallback_anchor


def item_has_location_context(item) -> bool:
    if item.type == "transport":
        return bool(
            item.place_id
            or item.location_name
            or item.address
            or item.origin_name
            or item.destination_name
            or item.maps_url
        )
    return bool(item.place_id or item.location_name or item.address)


def collect_item_warnings(ordered_items):
    """Missing details and tight gaps, each tied to the items it is about.

    Kept per item so a reader can narrow them to a window, as Today does; the
    trip summary flattens the missing details back into plain sentences.
    """
    tight_gap_warnings = []
    missing_information = []

    for index, item in enumerate(ordered_items):
        if (
            not item.start_at
            and not item.be_there_at
            and not item.end_at
            and not hotel_fallback_anchor(item)
        ):
            missing_information.append(
                {"item_id": str(item.id), "text": f"{item.title} has no date or time yet."}
            )
        if not item_has_location_context(item):
            missing_information.append(
                {"item_id": str(item.id), "text": f"{item.title} is missing a location."}
            )

        if index < len(ordered_items) - 1:
            current_end = item_current_anchor(item)
            next_start = item_next_anchor(ordered_items[index + 1])
            current_uses_fallback = (
                current_end is not None
                and not (item.end_at or item.start_at or item.be_there_at)
            )
            next_uses_fallback = (
                next_start is not None
                and not (
                    ordered_items[index + 1].be_there_at
                    or ordered_items[index + 1].start_at
                    or ordered_items[index + 1].end_at
                )
            )
            if current_end and next_start and not current_uses_fallback and not next_uses_fallback:
                minutes = int((next_start - current_end).total_seconds() // 60)
                if 0 <= minutes < 60:
                    tight_gap_warnings.append(
                        {
                            "item_id": str(item.id),
                            "next_item_id": str(ordered_items[index + 1].id),
                            "minutes": minutes,
                            "text": f"{minutes}m gap between {item.title} and {ordered_items[index + 1].title}.",
                        }
                    )

    return missing_information, tight_gap_warnings


def build_trip_summary(trip, items):
    now = timezone.now()
    next_item = None
    counts_by_type = Counter()
    status_counts = Counter()

    ordered_items = list(items)
    for item in ordered_items:
        counts_by_type[item.type] += 1
        status_counts[item.status] += 1

        anchor = item.be_there_at or item.start_at or item.end_at
        if next_item is None and anchor and anchor >= now:
            next_item = item

    missing, tight_gap_warnings = collect_item_warnings(ordered_items)
    missing_information = [warning["text"] for warning in missing]

    summary = {
        "trip": {
            "id": str(trip.id),
            "title": trip.title,
        },
        "next_upcoming_item": None,
        "missing_information": missing_information,
        "tight_gap_warnings": tight_gap_warnings,
        "totals": {
            "items": len(ordered_items),
            "planned": status_counts.get("planned", 0),
            "booked": status_counts.get("booked", 0),
            "completed": status_counts.get("completed", 0),
            "cancelled": status_counts.get("cancelled", 0),
        },
        "date_range": {
            "start_date": trip.start_date,
            "end_date": trip.end_date,
        },
        "item_counts_by_type": counts_by_type,
    }

    if next_item is not None:
        summary["next_upcoming_item"] = {
            "id": str(next_item.id),
            "title": next_item.title,
            "type": next_item.type,
            "start_at": next_item.start_at,
            "end_at": next_item.end_at,
            "be_there_at": next_item.be_there_at,
        }

    return summary
