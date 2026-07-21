from django.db.models import Max
from django.utils import timezone
from rest_framework import serializers

from apps.trips.models import Place, TripPlace


PROVIDER_FIELDS = (
    "provider_formatted_address",
    "provider_latitude",
    "provider_longitude",
    "provider_types",
    "provider_locality_name",
    "provider_country_code",
)

CUSTOM_ENRICHMENT_FIELDS = (
    "address",
    "locality_name",
    "country_code",
)


def _normalize_identity_text(value):
    return " ".join(str(value or "").split()).casefold()


def _matching_custom_place(trip, place_data):
    name_key = _normalize_identity_text(place_data.get("name"))
    if not name_key:
        return None

    latitude = place_data.get("latitude")
    longitude = place_data.get("longitude")
    candidates = Place.objects.filter(
        owner=trip.owner,
        provider=Place.Provider.CUSTOM,
    )

    if latitude is not None and longitude is not None:
        candidates = candidates.filter(latitude=latitude, longitude=longitude)
        return next(
            (
                place
                for place in candidates.order_by("created_at")
                if _normalize_identity_text(place.name) == name_key
            ),
            None,
        )

    address_key = _normalize_identity_text(place_data.get("address"))
    locality_key = _normalize_identity_text(place_data.get("locality_name"))
    country_key = _normalize_identity_text(place_data.get("country_code"))
    if not address_key and not (locality_key and country_key):
        return None

    for place in candidates.order_by("created_at"):
        if _normalize_identity_text(place.name) != name_key:
            continue
        if address_key and _normalize_identity_text(place.address) == address_key:
            return place
        if (
            locality_key
            and country_key
            and _normalize_identity_text(place.locality_name) == locality_key
            and _normalize_identity_text(place.country_code) == country_key
        ):
            return place
    return None


def _enrich_custom_place(place, place_data):
    changed_fields = []
    for field_name in CUSTOM_ENRICHMENT_FIELDS:
        incoming_value = place_data.get(field_name)
        if incoming_value and not getattr(place, field_name):
            setattr(place, field_name, incoming_value)
            changed_fields.append(field_name)
    if changed_fields:
        changed_fields.append("updated_at")
        place.save(update_fields=changed_fields)
    return place


def resolve_owner_place(trip, *, place_id=None, place_data=None):
    if place_id:
        try:
            return Place.objects.get(id=place_id, owner=trip.owner)
        except Place.DoesNotExist as exc:
            raise serializers.ValidationError(
                {"place_id": ["Place is not available for this trip."]}
            ) from exc

    if not place_data:
        raise serializers.ValidationError(
            {"place_input": ["Place details are required."]}
        )

    provider = place_data.get("provider", Place.Provider.CUSTOM)
    provider_place_id = place_data.get("provider_place_id", "")
    refreshed_at = timezone.now() if provider != Place.Provider.CUSTOM else None
    if not provider_place_id:
        matching_place = _matching_custom_place(trip, place_data)
        if matching_place is not None:
            return _enrich_custom_place(matching_place, place_data)
        return Place.objects.create(
            owner=trip.owner,
            provider_refreshed_at=refreshed_at,
            **place_data,
        )

    place, created = Place.objects.get_or_create(
        owner=trip.owner,
        provider=provider,
        provider_place_id=provider_place_id,
        defaults={**place_data, "provider_refreshed_at": refreshed_at},
    )
    if created:
        return place

    changed_fields = []
    for field_name in PROVIDER_FIELDS:
        if field_name in place_data:
            setattr(place, field_name, place_data[field_name])
            changed_fields.append(field_name)
    place.provider_refreshed_at = refreshed_at
    changed_fields.extend(("provider_refreshed_at", "updated_at"))
    place.save(update_fields=changed_fields)
    return place


def attach_place_to_trip(trip, place, *, category=TripPlace.Category.OTHER, label=""):
    sequence = (
        trip.trip_places.aggregate(max_sequence=Max("sequence"))["max_sequence"]
        or 0
    )
    trip_place, _ = TripPlace.objects.get_or_create(
        trip=trip,
        place=place,
        defaults={
            "category": category,
            "label": label,
            "sequence": sequence + (1 if trip.trip_places.exists() else 0),
        },
    )
    return trip_place


def resolve_and_attach_trip_place(
    trip,
    *,
    place_id=None,
    place_data=None,
    category=TripPlace.Category.OTHER,
    label="",
):
    place = resolve_owner_place(trip, place_id=place_id, place_data=place_data)
    attach_place_to_trip(trip, place, category=category, label=label)
    return place
