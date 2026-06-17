from datetime import datetime


def _next_anchor(item):
    return item.get("be_there_at") or item.get("start_at") or item.get("end_at")


def _current_anchor(item):
    return item.get("end_at") or item.get("start_at") or item.get("be_there_at")


def _parse_datetime(value):
    if not value:
        return None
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


def add_gap_metadata(items: list[dict]) -> list[dict]:
    for index, item in enumerate(items):
        if index == len(items) - 1:
            item["gap_after"] = None
            continue

        current_anchor = _parse_datetime(_current_anchor(item))
        next_anchor = _parse_datetime(_next_anchor(items[index + 1]))

        if current_anchor is None or next_anchor is None:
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
