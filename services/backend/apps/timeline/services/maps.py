from __future__ import annotations

import re
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from urllib.parse import parse_qs, unquote, unquote_plus, urlencode, urlparse

_COORD_RE = re.compile(r"(?P<lat>[+-]?\d+(?:\.\d+)?),(?P<lng>[+-]?\d+(?:\.\d+)?)")
_GOOGLE_AT_RE = re.compile(r"@(?P<lat>[+-]?\d+(?:\.\d+)?),(?P<lng>[+-]?\d+(?:\.\d+)?)")
_GOOGLE_DATA_RE = re.compile(
    r"!3d(?P<lat>[+-]?\d+(?:\.\d+)?)!4d(?P<lng>[+-]?\d+(?:\.\d+)?)"
)
_COORDINATE_PRECISION = Decimal("0.0000001")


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
    return (
        parsed_latitude.quantize(_COORDINATE_PRECISION, rounding=ROUND_HALF_UP),
        parsed_longitude.quantize(_COORDINATE_PRECISION, rounding=ROUND_HALF_UP),
    )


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

    decoded_url = unquote(maps_url)
    google_data_match = _GOOGLE_DATA_RE.search(decoded_url)
    if google_data_match is not None:
        coordinates = _coordinate_pair(
            google_data_match.group("lat"), google_data_match.group("lng")
        )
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


def _text_candidate(value: str | None) -> str | None:
    if not value or _coordinates_from_text(value) is not None:
        return None
    candidate = unquote_plus(value).strip().replace("/", " ")
    candidate = re.sub(r"\s+", " ", candidate)
    return candidate or None


def resolve_maps_url(maps_url: str) -> dict:
    """Resolve metadata embedded in a map URL without following redirects."""
    parsed = urlparse(maps_url)
    hostname = (parsed.hostname or "").lower()
    query = parse_qs(parsed.query)
    provider = "other"
    if hostname == "maps.app.goo.gl" or hostname == "goo.gl":
        provider = "google"
        return {
            "provider": provider,
            "status": "short_url",
            "name": None,
            "address": None,
            "latitude": None,
            "longitude": None,
            "message": "This short link must be expanded in Google Maps before it can be verified.",
        }
    if "google." in hostname or hostname.endswith("google.com"):
        provider = "google"
    elif hostname == "maps.apple.com":
        provider = "apple"
    elif hostname.endswith("openstreetmap.org"):
        provider = "openstreetmap"

    coordinates = parse_maps_url_coordinates(maps_url)
    name = None
    address = None
    if provider == "google":
        parts = [part for part in parsed.path.split("/") if part]
        if "place" in parts:
            place_index = parts.index("place")
            if place_index + 1 < len(parts):
                name = _text_candidate(parts[place_index + 1])
        if name is None:
            name = _text_candidate((query.get("query") or query.get("q") or [None])[0])
    elif provider == "apple":
        name = _text_candidate((query.get("q") or [None])[0])
        address = _text_candidate((query.get("address") or [None])[0])
    elif provider == "openstreetmap":
        name = _text_candidate((query.get("query") or query.get("q") or [None])[0])

    latitude = str(coordinates[0]) if coordinates else None
    longitude = str(coordinates[1]) if coordinates else None
    if coordinates:
        status = "coordinates"
        message = "Coordinates were extracted. Confirm the name and address before saving."
    elif name:
        status = "name_only"
        message = "A name was extracted, but this URL does not contain coordinates."
    else:
        status = "unresolved"
        message = "No coordinates or place name could be extracted from this URL."

    return {
        "provider": provider,
        "status": status,
        "name": name,
        "address": address,
        "latitude": latitude,
        "longitude": longitude,
        "message": message,
    }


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


def build_google_maps_place_url(place) -> str:
    latitude = place.effective_latitude
    longitude = place.effective_longitude
    query = (
        f"{latitude},{longitude}"
        if latitude is not None and longitude is not None
        else place.effective_address or place.name
    )
    return f"https://www.google.com/maps/search/?{urlencode({'api': '1', 'query': query})}"


def _endpoint_query(place, linked_item, fallback_name) -> str | None:
    """One end of a route, as something Google Maps can resolve.

    Coordinates first because they land on the door rather than the city
    centre, then the place's own address or name, then whatever text the
    transfer stored. Google accepts a coordinate for one end and a name for the
    other, so the two ends are resolved independently.
    """
    if linked_item is not None:
        latitude, longitude = linked_item.latitude, linked_item.longitude
        if latitude is not None and longitude is not None:
            return f"{latitude},{longitude}"
    if place is not None:
        latitude, longitude = place.effective_latitude, place.effective_longitude
        if latitude is not None and longitude is not None:
            return f"{latitude},{longitude}"
        named = place.effective_address or place.name
        if named:
            return named
    return fallback_name or None


def build_transfer_directions_url(source) -> str | None:
    """Directions between a transfer's two ends, or None if either is unknown.

    Derived on read rather than stored: a transfer written before its endpoints
    had coordinates would otherwise keep an empty URL forever, and one whose
    place later moves would keep pointing at the old spot.
    """
    origin = _endpoint_query(source.origin_place, source.origin_item, source.origin_name)
    destination = _endpoint_query(
        source.destination_place, source.destination_item, source.destination_name
    )
    if not origin or not destination:
        return None
    return (
        "https://www.google.com/maps/dir/?"
        + urlencode({"api": "1", "origin": origin, "destination": destination})
    )
