from django.db import migrations


def _normalize(value):
    return " ".join(str(value or "").split()).casefold()


def _copy_missing_place_metadata(canonical, duplicate):
    changed_fields = []
    for field_name in (
        "address",
        "locality_name",
        "country_code",
        "provider_formatted_address",
        "provider_locality_name",
        "provider_country_code",
        "provider_types",
    ):
        if not getattr(canonical, field_name) and getattr(duplicate, field_name):
            setattr(canonical, field_name, getattr(duplicate, field_name))
            changed_fields.append(field_name)
    if changed_fields:
        canonical.save(update_fields=changed_fields)


def _merge_trip_place_associations(TripPlace, canonical, duplicate):
    for association in TripPlace.objects.filter(place=duplicate).order_by("created_at"):
        existing = TripPlace.objects.filter(
            trip_id=association.trip_id,
            place=canonical,
        ).first()
        if existing is None:
            association.place = canonical
            association.save(update_fields=["place"])
            continue

        changed_fields = []
        if not existing.label and association.label:
            existing.label = association.label
            changed_fields.append("label")
        if not existing.notes and association.notes:
            existing.notes = association.notes
            changed_fields.append("notes")
        if existing.category == "other" and association.category != "other":
            existing.category = association.category
            changed_fields.append("category")
        if association.sequence < existing.sequence:
            existing.sequence = association.sequence
            changed_fields.append("sequence")
        if changed_fields:
            existing.save(update_fields=changed_fields)
        association.delete()


def merge_duplicate_custom_places(apps, schema_editor):
    Place = apps.get_model("trips", "Place")
    TripPlace = apps.get_model("trips", "TripPlace")
    TripDestination = apps.get_model("trips", "TripDestination")
    TimelinePlan = apps.get_model("timeline", "TimelinePlan")
    TravelLeg = apps.get_model("timeline", "TravelLeg")
    TimelineItem = apps.get_model("timeline", "TimelineItem")
    MediaAsset = apps.get_model("attachments", "MediaAsset")

    groups = {}
    places = Place.objects.filter(
        provider="custom",
        latitude__isnull=False,
        longitude__isnull=False,
    ).order_by("created_at")
    for place in places:
        key = (
            place.owner_id,
            _normalize(place.name),
            place.latitude,
            place.longitude,
        )
        groups.setdefault(key, []).append(place)

    for duplicates in groups.values():
        if len(duplicates) < 2:
            continue
        canonical = duplicates[0]
        for duplicate in duplicates[1:]:
            _copy_missing_place_metadata(canonical, duplicate)
            _merge_trip_place_associations(TripPlace, canonical, duplicate)
            TripDestination.objects.filter(place=duplicate).update(place=canonical)
            TimelinePlan.objects.filter(place=duplicate).update(place=canonical)
            TimelinePlan.objects.filter(origin_place=duplicate).update(
                origin_place=canonical
            )
            TimelinePlan.objects.filter(destination_place=duplicate).update(
                destination_place=canonical
            )
            TravelLeg.objects.filter(origin_place=duplicate).update(
                origin_place=canonical
            )
            TravelLeg.objects.filter(destination_place=duplicate).update(
                destination_place=canonical
            )
            TimelineItem.objects.filter(place=duplicate).update(place=canonical)
            TimelineItem.objects.filter(origin_place=duplicate).update(
                origin_place=canonical
            )
            TimelineItem.objects.filter(destination_place=duplicate).update(
                destination_place=canonical
            )
            MediaAsset.objects.filter(place=duplicate).update(place=canonical)
            duplicate.delete()


class Migration(migrations.Migration):

    dependencies = [
        ("attachments", "0004_mediaasset"),
        ("timeline", "0008_structured_endpoint_places"),
        ("trips", "0003_place_locality_fields"),
    ]

    operations = [
        migrations.RunPython(
            merge_duplicate_custom_places,
            reverse_code=migrations.RunPython.noop,
        )
    ]
