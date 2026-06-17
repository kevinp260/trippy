from datetime import timezone as dt_timezone

from django.utils import timezone
from django.utils.text import slugify


def _escape_ics_text(value: str) -> str:
    return (
        value.replace("\\", "\\\\")
        .replace("\r\n", "\\n")
        .replace("\n", "\\n")
        .replace(",", "\\,")
        .replace(";", "\\;")
    )


def _fold_ics_line(line: str) -> list[str]:
    if len(line) <= 75:
        return [line]

    folded = []
    remaining = line
    while len(remaining) > 75:
        folded.append(remaining[:75])
        remaining = f" {remaining[75:]}"
    folded.append(remaining)
    return folded


def _append_line(lines: list[str], line: str):
    lines.extend(_fold_ics_line(line))


def build_trip_calendar(trip, items):
    now = timezone.now().strftime("%Y%m%dT%H%M%SZ")
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Tripline//Trip Calendar//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        f"X-WR-CALNAME:{_escape_ics_text(trip.title)}",
    ]

    for item in items:
        start = item.be_there_at or item.start_at or item.end_at
        if start is None:
            continue

        _append_line(lines, "BEGIN:VEVENT")
        _append_line(lines, f"UID:{item.id}@tripline")
        _append_line(lines, f"DTSTAMP:{now}")
        _append_line(
            lines,
            f"DTSTART:{start.astimezone(dt_timezone.utc).strftime('%Y%m%dT%H%M%SZ')}",
        )

        if item.end_at:
            _append_line(
                lines,
                f"DTEND:{item.end_at.astimezone(dt_timezone.utc).strftime('%Y%m%dT%H%M%SZ')}",
            )

        _append_line(lines, f"SUMMARY:{_escape_ics_text(item.title)}")
        _append_line(lines, f"CATEGORIES:{item.type.upper()}")

        if item.status == item.Status.CANCELLED:
            _append_line(lines, "STATUS:CANCELLED")
        else:
            _append_line(lines, "STATUS:CONFIRMED")

        description_parts = [item.description] if item.description else []
        if item.provider_name:
            description_parts.append(f"Provider: {item.provider_name}")
        if item.reference_code:
            description_parts.append(f"Reference: {item.reference_code}")
        if description_parts:
            _append_line(
                lines,
                f"DESCRIPTION:{_escape_ics_text(chr(10).join(description_parts))}",
            )

        location_parts = [value for value in (item.location_name, item.address) if value]
        if location_parts:
            _append_line(
                lines,
                f"LOCATION:{_escape_ics_text(', '.join(location_parts))}",
            )

        if item.maps_url:
            _append_line(lines, f"URL:{item.maps_url}")

        _append_line(lines, "END:VEVENT")

    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n"


def build_trip_calendar_filename(trip):
    slug = slugify(trip.title) or "tripline-trip"
    return f"{slug}.ics"
