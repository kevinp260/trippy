import json
from datetime import timedelta
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from django.conf import settings
from django.core.cache import cache
from django.utils import timezone


class WeatherProviderError(Exception):
    pass


def _weather_coordinate(trip):
    destination = (
        trip.destinations.select_related("place")
        .filter(latitude__isnull=False, longitude__isnull=False)
        .first()
    )
    if destination:
        return destination.effective_latitude, destination.effective_longitude, {
            "type": "destination",
            "id": str(destination.id),
            "label": destination.label,
        }

    for destination in trip.destinations.select_related("place").all():
        if (
            destination.effective_latitude is not None
            and destination.effective_longitude is not None
        ):
            return destination.effective_latitude, destination.effective_longitude, {
                "type": "destination",
                "id": str(destination.id),
                "label": destination.label,
            }

    for trip_place in trip.trip_places.select_related("place").all():
        place = trip_place.place
        if place.effective_latitude is not None and place.effective_longitude is not None:
            return place.effective_latitude, place.effective_longitude, {
                "type": "place",
                "id": str(place.id),
                "label": trip_place.label or place.name,
            }

    item = (
        trip.timeline_items.filter(latitude__isnull=False, longitude__isnull=False)
        .order_by("start_at", "created_at")
        .first()
    )
    if item:
        return item.latitude, item.longitude, {
            "type": "timeline_item",
            "id": str(item.id),
            "label": item.location_name or item.display_title,
        }
    return None


class OpenMeteoWeatherProvider:
    def __init__(self, base_url=None):
        self.base_url = base_url or settings.WEATHER_PROVIDER_URL

    def current(self, latitude, longitude, timezone_name):
        if not self.base_url:
            raise WeatherProviderError("Weather provider is not configured.")
        query = urlencode(
            {
                "latitude": str(latitude),
                "longitude": str(longitude),
                "current": "temperature_2m,apparent_temperature,weather_code,wind_speed_10m",
                "timezone": timezone_name,
                "forecast_days": 1,
            }
        )
        request = Request(
            f"{self.base_url}?{query}",
            headers={"Accept": "application/json", "User-Agent": "Trippy/2"},
        )
        try:
            with urlopen(request, timeout=5) as response:
                payload = json.loads(response.read().decode("utf-8"))
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError) as exc:
            raise WeatherProviderError("Weather provider request failed.") from exc

        current = payload.get("current")
        units = payload.get("current_units", {})
        if not isinstance(current, dict) or "temperature_2m" not in current:
            raise WeatherProviderError("Weather provider returned incomplete data.")
        return {
            "temperature": current.get("temperature_2m"),
            "apparent_temperature": current.get("apparent_temperature"),
            "weather_code": current.get("weather_code"),
            "wind_speed": current.get("wind_speed_10m"),
            "observed_at": current.get("time"),
            "units": {
                "temperature": units.get("temperature_2m", "°C"),
                "wind_speed": units.get("wind_speed_10m", "km/h"),
            },
        }


def build_trip_weather(trip, provider=None):
    coordinate = _weather_coordinate(trip)
    attribution = {
        "name": "Open-Meteo",
        "url": settings.WEATHER_ATTRIBUTION_URL or None,
    }
    if coordinate is None:
        return {
            "status": "unavailable",
            "reason": "no_location",
            "attribution": attribution,
        }

    latitude, longitude, source = coordinate
    cache_key = (
        f"trip-weather:v1:{round(float(latitude), 2):.2f}:"
        f"{round(float(longitude), 2):.2f}:{trip.timezone}"
    )
    cached = cache.get(cache_key)
    if cached:
        return {**cached, "cache_status": "hit"}

    provider = provider or OpenMeteoWeatherProvider()
    try:
        current = provider.current(latitude, longitude, trip.timezone)
    except WeatherProviderError:
        return {
            "status": "unavailable",
            "reason": "provider_error",
            "location": {
                "latitude": latitude,
                "longitude": longitude,
                "source": source,
            },
            "attribution": attribution,
        }

    fetched_at = timezone.now()
    result = {
        "status": "ready",
        "cache_status": "miss",
        "location": {
            "latitude": latitude,
            "longitude": longitude,
            "source": source,
        },
        "current": current,
        "fetched_at": fetched_at,
        "expires_at": fetched_at + timedelta(seconds=settings.WEATHER_CACHE_SECONDS),
        "attribution": attribution,
    }
    cache.set(cache_key, result, timeout=settings.WEATHER_CACHE_SECONDS)
    return result
