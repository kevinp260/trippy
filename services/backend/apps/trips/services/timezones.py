"""Resolving a place's IANA timezone from the coordinates it already carries.

A flight has two ends in two zones. Times were being entered and read in
whatever zone the browser happened to be in, so a Tirana to Istanbul hop came
out hours longer than it is, and the return came out negative.

Fixing that needs the IANA id for each end — `Europe/Istanbul`, not a UTC
offset. An offset is only true at one instant: store +03:00 today and a flight
booked across a daylight-saving change reads an hour wrong. The id resolves the
offset at the moment it is used.

The lookup is offline. Places already store latitude and longitude, so no API
key, no per-place network call, and no dependency on which Places tier the
project is on.
"""

from __future__ import annotations

from decimal import Decimal
from functools import lru_cache

from timezonefinder import TimezoneFinder


@lru_cache(maxsize=1)
def _finder() -> TimezoneFinder:
    """One instance for the process.

    Constructing it reads the boundary data from disk, which is slow enough
    that doing it per call would show up on any endpoint that saves places.
    """
    return TimezoneFinder()


def timezone_for_coordinates(
    latitude: Decimal | float | None,
    longitude: Decimal | float | None,
) -> str | None:
    """The IANA timezone containing a point, or None when it cannot be resolved.

    Returns None for missing coordinates and for the open ocean, where there is
    no civil timezone to name. Callers should treat that as "unknown" and fall
    back to the trip's own timezone rather than guessing.
    """
    if latitude is None or longitude is None:
        return None

    try:
        return _finder().timezone_at(lat=float(latitude), lng=float(longitude))
    except (TypeError, ValueError):
        # Coordinates outside the valid range reach here rather than raising
        # out of a save.
        return None
