from datetime import datetime

from .hotel_windows import dict_current_anchor, dict_next_anchor


def _parse_datetime(value):
    if not value:
        return None
    if isinstance(value, datetime):
        return value
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def _format_gap_text(minutes: int) -> tuple[str, str]:
    if minutes < 0:
        return "overlap", "Overlaps next item"
    if minutes < 60:
        return "tight", f"{minutes}m gap - tight"

    hours, remaining = divmod(minutes, 60)
    if remaining:
        text = f"{hours}h {remaining}m until next item"
    else:
        text = f"{hours}h until next item"
    return "free_time", text


def _is_internal_plan_transition(current: dict, next_item: dict) -> bool:
    plan_id = current.get("plan")
    if not plan_id or plan_id != next_item.get("plan"):
        return False

    current_kind = current.get("occurrence_kind")
    next_kind = next_item.get("occurrence_kind")
    current_sequence = current.get("sequence")
    next_sequence = next_item.get("sequence")

    if (
        current_kind == "departure"
        and next_kind == "arrival"
        and isinstance(current_sequence, int)
        and isinstance(next_sequence, int)
        and next_sequence == current_sequence + 1
    ):
        return True

    return current_kind == "check_in" and next_kind == "check_out"


def add_gap_metadata(items: list[dict]) -> list[dict]:
    for index, item in enumerate(items):
        if index == len(items) - 1:
            item["gap_after"] = None
            continue

        if _is_internal_plan_transition(item, items[index + 1]):
            item["gap_after"] = None
            continue

        current_anchor_value, current_is_fallback = dict_current_anchor(item)
        next_anchor_value, next_is_fallback = dict_next_anchor(items[index + 1])
        current_anchor = _parse_datetime(current_anchor_value)
        next_anchor = _parse_datetime(next_anchor_value)

        if (
            current_anchor is None
            or next_anchor is None
            or current_is_fallback
            or next_is_fallback
        ):
            item["gap_after"] = None
            continue

        minutes = int((next_anchor - current_anchor).total_seconds() // 60)
        label, text = _format_gap_text(minutes)
        item["gap_after"] = {
            "minutes": minutes,
            "label": label,
            "text": text,
        }

    return items
