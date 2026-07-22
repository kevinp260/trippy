from datetime import date
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.utils import timezone

from .hotel_windows import hotel_fallback_anchor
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
