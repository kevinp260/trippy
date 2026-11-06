from datetime import date, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.utils import timezone

from .hotel_windows import hotel_fallback_anchor, item_current_anchor, item_next_anchor
from .placement import display_anchor_for_item
from .timeline_ordering import get_timeline_items


def resolve_display_timezone(timezone_name):
    if not timezone_name:
        return timezone.get_current_timezone()

    try:
        return ZoneInfo(timezone_name)
    except ZoneInfoNotFoundError:
        return timezone.get_current_timezone()


def item_occurs_on_local_date(item, target_date: date, display_timezone) -> bool:
    if item.start_at and item.end_at:
        local_start = timezone.localtime(item.start_at, display_timezone)
        local_end = timezone.localtime(item.end_at, display_timezone)
        if local_start.date() <= target_date <= local_end.date():
            return True

    for candidate in (item.be_there_at, item.start_at, item.end_at):
        if candidate and timezone.localtime(candidate, display_timezone).date() == target_date:
            return True

    fallback = hotel_fallback_anchor(item)
    if fallback and timezone.localtime(fallback, display_timezone).date() == target_date:
        return True

    display_anchor, source = display_anchor_for_item(item)
    if (
        source == "placement"
        and display_anchor
        and timezone.localtime(display_anchor, display_timezone).date() == target_date
    ):
        return True

    return False


def build_today_queryset(queryset, target_date: date, display_timezone):
    ordered_items = get_timeline_items(queryset)
    return [
        item
        for item in ordered_items
        if item_occurs_on_local_date(item, target_date, display_timezone)
    ]


def _local_date(value, display_timezone):
    return timezone.localtime(value, display_timezone).date() if value else None


def find_current_lodging(items, target_date: date, display_timezone):
    """The stay you are in on `target_date`, and when you leave it.

    A stay is two moments, check-in and check-out, and only those two days
    have anything on the timeline. Looking for a hotel item dated today
    therefore said "Not scheduled" on every night in between. This pairs the
    two moments of each stay and picks the one whose range covers the day.

    - A stay without a check-out time counts on its check-in day only; there
      is nothing to say how long it runs.
    - On a changeover day two stays cover the date. The one checked into wins,
      because that is where the night is spent.

    Returns `(check_in_item, check_out_at)`. A hotel item that belongs to no
    plan (stored before plans existed) still counts on its own date.
    """
    stays = {}
    for item in items:
        if item.type != "hotel":
            continue
        if not item.plan_id:
            continue
        stay = stays.setdefault(item.plan_id, {})
        if item.occurrence_kind in {"check_in", "check_out"}:
            stay[item.occurrence_kind] = item

    candidates = []
    for stay in stays.values():
        check_in = stay.get("check_in")
        if check_in is None:
            continue
        check_out = stay.get("check_out")
        check_in_date = _local_date(item_next_anchor(check_in), display_timezone)
        check_out_at = item_current_anchor(check_out) if check_out else None
        check_out_date = _local_date(check_out_at, display_timezone)
        if check_in_date is None:
            continue
        if check_out_date is None:
            covers = check_in_date == target_date
        else:
            covers = check_in_date <= target_date <= check_out_date
        if not covers:
            continue
        sleeps_here = check_out_date is None or check_out_date > target_date
        candidates.append(((sleeps_here, check_in_date), check_in, check_out_at))

    if candidates:
        candidates.sort(key=lambda candidate: candidate[0], reverse=True)
        _key, check_in, check_out_at = candidates[0]
        return check_in, check_out_at

    for item in items:
        if (
            item.type == "hotel"
            and not item.plan_id
            and item_occurs_on_local_date(item, target_date, display_timezone)
        ):
            return item, None
    return None, None


def items_in_window(items, start_date: date, days: int, display_timezone):
    """Ids of the items that happen on any of `days` dates from `start_date`."""
    dates = [start_date + timedelta(days=offset) for offset in range(days)]
    return {
        str(item.id)
        for item in items
        if any(item_occurs_on_local_date(item, day, display_timezone) for day in dates)
    }


def _locality(place):
    if place is None:
        return None
    return place.effective_locality_name or None


def find_current_city(items, now, lodging=None):
    """The town you are in at `now`, from what has already happened.

    Today's heading used the weather location, which is the trip's first
    located place: mid-trip it said "Today in Tirana International Airport".
    This walks the moments up to now and keeps the latest one that says where
    you are: an arrival or a transfer by where it ends, anything else (a
    check-in, a meal, an event) by its own place. A departure says only where
    you are leaving, so it is skipped. The stay covering today is the fallback.

    Returns a locality name ("Valencia"), or None when nothing places you.
    """
    city = None
    for item in items:
        anchor = item_next_anchor(item)
        if anchor is None or anchor > now:
            continue
        if item.occurrence_kind == "departure":
            continue
        if item.occurrence_kind in {"arrival", "transfer"}:
            place = item.destination_place or item.place
        else:
            place = item.place
        city = _locality(place) or city
    if city is None and lodging is not None:
        city = _locality(lodging.place)
    return city
