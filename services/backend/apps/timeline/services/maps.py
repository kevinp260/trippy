from __future__ import annotations

import re
from decimal import Decimal, InvalidOperation
from urllib.parse import parse_qs, unquote, urlparse

_COORD_RE = re.compile(r"(?P<lat>[+-]?\d+(?:\.\d+)?),(?P<lng>[+-]?\d+(?:\.\d+)?)")
_GOOGLE_AT_RE = re.compile(r"@(?P<lat>[+-]?\d+(?:\.\d+)?),(?P<lng>[+-]?\d+(?:\.\d+)?)")


def _clean_decimal(value: str) -> Decimal | None:
    try:
        coordinate = Decimal(value.strip())
    except (InvalidOperation, AttributeError):
        return None
    return coordinate


def _valid_coordinates(latitude: Decimal, longitude: Decimal) -> bool:
    return Decimal("-90") <= latitude <= Decimal("90") and Decimal(
        "-180"
    ) <= longitude <= Decimal("180")


def _coordinate_pair(latitude: str, longitude: str) -> tuple[Decimal, Decimal] | None:
    parsed_latitude = _clean_decimal(latitude)
    parsed_longitude = _clean_decimal(longitude)
    if parsed_latitude is None or parsed_longitude is None:
        return None
    if not _valid_coordinates(parsed_latitude, parsed_longitude):
        return None
    return parsed_latitude, parsed_longitude


def _coordinates_from_text(value: str) -> tuple[Decimal, Decimal] | None:
    match = _COORD_RE.search(unquote(value))
    if match is None:
        return None
    return _coordinate_pair(match.group("lat"), match.group("lng"))


def parse_maps_url_coordinates(maps_url: str | None) -> tuple[Decimal, Decimal] | None:
    """Extract coordinates embedded in known map URL formats without external lookups."""
    if not maps_url:
        return None

    parsed = urlparse(maps_url)
    query = parse_qs(parsed.query)

    if "mlat" in query and "mlon" in query:
        coordinates = _coordinate_pair(query["mlat"][0], query["mlon"][0])
        if coordinates is not None:
            return coordinates

    if "ll" in query:
        coordinates = _coordinates_from_text(query["ll"][0])
        if coordinates is not None:
            return coordinates

    for key in ("q", "query", "destination", "daddr", "saddr"):
        for value in query.get(key, []):
            coordinates = _coordinates_from_text(value)
            if coordinates is not None:
                return coordinates

    google_at_match = _GOOGLE_AT_RE.search(unquote(parsed.path))
    if google_at_match is not None:
        coordinates = _coordinate_pair(
            google_at_match.group("lat"), google_at_match.group("lng")
        )
        if coordinates is not None:
            return coordinates

    return None


def build_google_maps_directions_url(
    origin_latitude: Decimal,
    origin_longitude: Decimal,
    destination_latitude: Decimal,
    destination_longitude: Decimal,
) -> str:
    """Build a Google Maps directions URL from known coordinates."""
    return (
        "https://www.google.com/maps/dir/?api=1"
        f"&origin={origin_latitude},{origin_longitude}"
        f"&destination={destination_latitude},{destination_longitude}"
    )
