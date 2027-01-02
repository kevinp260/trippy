from datetime import date, datetime, timedelta, timezone as dt_timezone
from io import BytesIO
import json

import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.attachments.models import MediaAsset
from apps.timeline.models import TimelineItem
from apps.sharing.models import TripMembership

from .models import Place, Trip, TripDestination, TripPlace


User = get_user_model()


def auth_client(user):
    client = APIClient()
    token = RefreshToken.for_user(user)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
    return client


@pytest.mark.django_db
def test_user_cannot_access_another_users_trip():
    owner = User.objects.create_user(username="owner", password="Password123!")
    outsider = User.objects.create_user(username="outsider", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Private Trip")

    response = auth_client(outsider).get(f"/api/v1/trips/{trip.id}/")

    assert response.status_code == 404


@pytest.mark.django_db
def test_user_can_crud_their_trip():
    user = User.objects.create_user(username="traveler", password="Password123!")
    client = auth_client(user)

    create_response = client.post(
        "/api/v1/trips/",
        {
            "title": "Spain Trip",
            "description": "Cities and train rides",
            "start_date": str(date.today()),
            "end_date": str(date.today() + timedelta(days=5)),
        },
        format="json",
    )

    assert create_response.status_code == 201
    trip_id = create_response.json()["id"]

    patch_response = client.patch(
        f"/api/v1/trips/{trip_id}/",
        {"main_location": "Madrid"},
        format="json",
    )

    assert patch_response.status_code == 200
    assert patch_response.json()["main_location"] == "Madrid"

    delete_response = client.delete(f"/api/v1/trips/{trip_id}/")

    assert delete_response.status_code == 204
    assert Trip.objects.filter(id=trip_id).count() == 0


@pytest.mark.django_db
def test_globe_response_counts_memories_independently_from_timeline_items():
    user = User.objects.create_user(
        username="memory-counter", password="Password123!"
    )
    trip = Trip.objects.create(owner=user, title="Memory count trip")
    for index in range(3):
        TimelineItem.objects.create(
            trip=trip,
            title=f"Timeline item {index}",
            type="activity",
        )
    for index in range(2):
        MediaAsset.objects.create(
            owner=user,
            trip=trip,
            file=f"media/test-memory-{index}.webp",
            original_filename=f"test-memory-{index}.webp",
            content_type="image/webp",
            media_type=MediaAsset.MediaType.PHOTO,
            size_bytes=128,
            processing_status=MediaAsset.ProcessingStatus.READY,
        )

    response = auth_client(user).get("/api/v1/trips/globe/")

    assert response.status_code == 200
    assert response.json()["trips"][0]["items_count"] == 3
    assert response.json()["trips"][0]["media_count"] == 2
    assert response.json()["trips"][0]["collaborator_count"] == 0


@pytest.mark.django_db
def test_trip_counts_are_the_same_for_everyone_on_it_and_do_not_multiply():
    owner = User.objects.create_user(username="counting-owner", password="Password123!")
    guests = [
        User.objects.create_user(username=f"counting-guest-{index}", password="Password123!")
        for index in range(2)
    ]
    trip = Trip.objects.create(owner=owner, title="Counted")
    empty = Trip.objects.create(owner=owner, title="Empty")
    for guest in guests:
        TripMembership.objects.create(trip=trip, user=guest)
    for index in range(3):
        TimelineItem.objects.create(trip=trip, title=f"Item {index}", type="activity")

    trips = auth_client(owner).get("/api/v1/trips/globe/").json()["trips"]
    assert len(trips) == 2
    counts = {
        entry["id"]: (entry["items_count"], entry["media_count"], entry["collaborator_count"])
        for entry in trips
    }
    assert counts == {str(trip.id): (3, 0, 2), str(empty.id): (0, 0, 0)}

    seen_by_guest = auth_client(guests[0]).get(f"/api/v1/trips/{trip.id}/").json()
    assert seen_by_guest["items_count"] == 3
    assert seen_by_guest["collaborator_count"] == 2


@pytest.mark.django_db
def test_trip_collections_use_travel_priority_order_and_allow_explicit_ordering():
    user = User.objects.create_user(
        username="trip-orderer", password="Password123!"
    )
    today = date.today()
    trips = [
        Trip.objects.create(
            owner=user,
            title="Older current",
            start_date=today - timedelta(days=10),
            end_date=today + timedelta(days=1),
        ),
        Trip.objects.create(
            owner=user,
            title="Newer current",
            start_date=today - timedelta(days=2),
            end_date=today + timedelta(days=3),
        ),
        Trip.objects.create(
            owner=user,
            title="Near upcoming",
            start_date=today + timedelta(days=5),
            end_date=today + timedelta(days=8),
        ),
        Trip.objects.create(
            owner=user,
            title="Far upcoming",
            start_date=today + timedelta(days=30),
            end_date=today + timedelta(days=35),
        ),
        Trip.objects.create(
            owner=user,
            title="Recently completed",
            start_date=today - timedelta(days=12),
            end_date=today - timedelta(days=3),
        ),
        Trip.objects.create(
            owner=user,
            title="Older completed",
            start_date=today - timedelta(days=100),
            end_date=today - timedelta(days=90),
        ),
        Trip.objects.create(owner=user, title="Undated trip"),
    ]
    client = auth_client(user)

    globe_response = client.get("/api/v1/trips/globe/")
    list_response = client.get("/api/v1/trips/")
    explicitly_ordered_response = client.get("/api/v1/trips/?ordering=start_date")

    expected_titles = [
        "Newer current",
        "Older current",
        "Near upcoming",
        "Far upcoming",
        "Recently completed",
        "Older completed",
        "Undated trip",
    ]
    assert globe_response.status_code == 200
    assert [trip["title"] for trip in globe_response.json()["trips"]] == expected_titles
    assert list_response.status_code == 200
    assert [trip["title"] for trip in list_response.json()["results"]] == expected_titles
    assert explicitly_ordered_response.status_code == 200
    explicitly_ordered_titles = [
        trip["title"] for trip in explicitly_ordered_response.json()["results"]
    ]
    assert explicitly_ordered_titles == [
        trips[5].title,
        trips[4].title,
        trips[0].title,
        trips[1].title,
        trips[2].title,
        trips[3].title,
        trips[6].title,
    ]


@pytest.mark.django_db
@override_settings(MEDIA_IMAGE_MAX_DIMENSION=500, MEDIA_IMAGE_WEBP_QUALITY=80)
def test_trip_cover_upload_is_resized_and_compressed(tmp_path):
    user = User.objects.create_user(
        username="cover-owner",
        password="Password123!",
    )
    trip = Trip.objects.create(owner=user, title="Cover trip")
    content = BytesIO()
    Image.effect_noise((1200, 800), 80).convert("RGB").save(content, format="PNG")
    cover = SimpleUploadedFile(
        "original-cover.png",
        content.getvalue(),
        content_type="image/png",
    )

    with override_settings(MEDIA_ROOT=tmp_path):
        response = auth_client(user).patch(
            f"/api/v1/trips/{trip.id}/",
            {"cover_image": cover},
            format="multipart",
        )

        assert response.status_code == 200
        trip.refresh_from_db()
        assert trip.cover_image.name.endswith(".webp")
        with trip.cover_image.open("rb") as stored_cover:
            with Image.open(stored_cover) as image:
                assert image.format == "WEBP"
                assert image.size == (500, 333)


def cover_photo(trip, **fields):
    values = {
        "owner": trip.owner,
        "trip": trip,
        "file": "media/cover.webp",
        "original_filename": "cover.webp",
        "content_type": "image/webp",
        "media_type": MediaAsset.MediaType.PHOTO,
        "size_bytes": 128,
        "processing_status": MediaAsset.ProcessingStatus.READY,
    }
    return MediaAsset.objects.create(**{**values, **fields})


@pytest.mark.django_db
def test_a_photo_of_the_trip_can_be_its_cover_until_it_is_taken_back():
    owner = User.objects.create_user(username="cover-picker", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Rome")
    photo = cover_photo(trip)
    client = auth_client(owner)
    address = f"/api/v1/trips/{trip.id}/"

    assert client.get(address).json()["cover_media"] is None

    picked = client.patch(address, {"cover_media": str(photo.id)}, format="json")
    assert picked.status_code == 200
    assert picked.json()["cover_media"] == str(photo.id)
    assert client.get("/api/v1/trips/globe/").json()["trips"][0]["cover_media"] == str(photo.id)

    # Saving the name leaves the cover alone.
    client.patch(address, {"title": "Rome 2026"}, format="json")
    assert client.get(address).json()["cover_media"] == str(photo.id)

    assert client.patch(address, {"cover_media": None}, format="json").status_code == 200
    assert client.get(address).json()["cover_media"] is None
    assert MediaAsset.objects.filter(id=photo.id).exists()


@pytest.mark.django_db
def test_an_editor_picks_the_cover_and_a_reader_only_sees_it():
    owner = User.objects.create_user(username="cover-host", password="Password123!")
    editor = User.objects.create_user(username="cover-editor", password="Password123!")
    reader = User.objects.create_user(username="cover-reader", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Rome")
    TripMembership.objects.create(trip=trip, user=editor, role=TripMembership.Role.EDITOR)
    TripMembership.objects.create(trip=trip, user=reader, role=TripMembership.Role.READER)
    photo = cover_photo(trip)
    address = f"/api/v1/trips/{trip.id}/"
    body = {"cover_media": str(photo.id)}

    assert auth_client(reader).patch(address, body, format="json").status_code == 403
    assert auth_client(editor).patch(address, body, format="json").status_code == 200
    assert auth_client(reader).get(address).json()["cover_media"] == str(photo.id)


@pytest.mark.django_db
def test_a_cover_is_a_ready_photo_of_the_same_trip():
    owner = User.objects.create_user(username="cover-rules", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Rome")
    other = Trip.objects.create(owner=owner, title="Lisbon")
    client = auth_client(owner)
    refused = [
        cover_photo(other),
        cover_photo(trip, media_type=MediaAsset.MediaType.VIDEO, content_type="video/mp4"),
        cover_photo(trip, processing_status=MediaAsset.ProcessingStatus.FAILED),
    ]

    for media in refused:
        response = client.patch(
            f"/api/v1/trips/{trip.id}/", {"cover_media": str(media.id)}, format="json"
        )
        assert response.status_code == 400
        assert "cover_media" in response.json()["errors"]

    created = client.post(
        "/api/v1/trips/", {"title": "New", "cover_media": str(refused[0].id)}, format="json"
    )
    assert created.status_code == 400


@pytest.mark.django_db
def test_deleting_the_cover_photo_leaves_the_trip_without_a_picked_cover():
    owner = User.objects.create_user(username="cover-deleter", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Rome")
    trip.cover_media = cover_photo(trip)
    trip.save()
    client = auth_client(owner)

    assert client.delete(f"/api/v1/media/{trip.cover_media_id}/").status_code == 204
    assert client.get(f"/api/v1/trips/{trip.id}/").json()["cover_media"] is None

    # A trip and the photo on its cover point at each other; both still go.
    trip.refresh_from_db()
    trip.cover_media = cover_photo(trip)
    trip.save()
    assert client.delete(f"/api/v1/trips/{trip.id}/").status_code == 204
    assert not MediaAsset.objects.filter(trip_id=trip.id).exists()


@pytest.mark.django_db
def test_owner_can_reorder_trip_timeline():
    user = User.objects.create_user(username="planner", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Italy")
    first = TimelineItem.objects.create(trip=trip, type="flight", title="Flight", manual_order=0)
    second = TimelineItem.objects.create(trip=trip, type="hotel", title="Hotel", manual_order=1)

    response = auth_client(user).post(
        f"/api/v1/trips/{trip.id}/timeline/reorder/",
        {"item_ids": [str(second.id), str(first.id)]},
        format="json",
    )

    assert response.status_code == 200
    first.refresh_from_db()
    second.refresh_from_db()
    assert second.manual_order == 0
    assert first.manual_order == 1
    assert [item["id"] for item in response.json()["items"]] == [str(second.id), str(first.id)]


@pytest.mark.django_db
def test_trip_calendar_export_returns_ics_file():
    user = User.objects.create_user(username="calendar", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Paris")
    TimelineItem.objects.create(
        trip=trip,
        type="event",
        title="Museum entry",
        start_at=datetime(2026, 6, 20, 8, 0, tzinfo=dt_timezone.utc),
        end_at=datetime(2026, 6, 20, 10, 0, tzinfo=dt_timezone.utc),
        location_name="Louvre",
    )

    response = auth_client(user).get(f"/api/v1/trips/{trip.id}/calendar/")

    assert response.status_code == 200
    assert response["Content-Type"].startswith("text/calendar")
    assert "attachment; filename=" in response["Content-Disposition"]
    assert "BEGIN:VCALENDAR" in response.content.decode()
    assert "SUMMARY:Museum entry" in response.content.decode()


@pytest.mark.django_db
def test_trip_overview_returns_trip_summary_and_items():
    user = User.objects.create_user(username="overview", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Madrid")
    item = TimelineItem.objects.create(
        trip=trip,
        type="flight",
        title="Flight in",
        manual_order=0,
        start_at=datetime(2026, 6, 20, 8, 0, tzinfo=dt_timezone.utc),
    )

    response = auth_client(user).get(f"/api/v1/trips/{trip.id}/overview/")

    assert response.status_code == 200
    data = response.json()
    assert data["trip"]["id"] == str(trip.id)
    assert data["summary"]["totals"]["items"] == 1
    assert len(data["items"]) == 1
    assert data["items"][0]["id"] == str(item.id)


@pytest.mark.django_db
def test_trip_overview_does_not_flag_transfer_with_route_fields_as_missing_location():
    user = User.objects.create_user(username="transfer-overview", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Valencia")
    TimelineItem.objects.create(
        trip=trip,
        type="transport",
        title="Hotel to station",
        origin_name="Travelodge Valencia Aeropuerto Hotel",
        destination_name="Joaquin Sorolla Train Station",
        maps_url="https://maps.example/route",
        start_at=datetime(2026, 6, 20, 8, 30, tzinfo=dt_timezone.utc),
    )

    response = auth_client(user).get(f"/api/v1/trips/{trip.id}/overview/")

    assert response.status_code == 200
    assert response.json()["summary"]["missing_information"] == []


@pytest.mark.django_db
def test_trip_places_destinations_and_map_data_preserve_legacy_locations():
    user = User.objects.create_user(username="mapper", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Spain Escape")
    legacy_item = TimelineItem.objects.create(
        trip=trip,
        type="activity",
        title="Legacy viewpoint",
        location_name="Bunkers del Carmel",
        latitude="41.4187000",
        longitude="2.1520000",
    )
    name_only_legacy_item = TimelineItem.objects.create(
        trip=trip,
        type="hotel",
        title="Legacy hotel",
        location_name="Hotel without coordinates",
    )
    client = auth_client(user)

    place_response = client.post(
        f"/api/v1/trips/{trip.id}/places/",
        {
            "label": "Main stay",
            "category": "hotel",
            "sequence": 1,
            "place_input": {
                "name": "Hotel Example",
                "provider": "google",
                "provider_place_id": "google-place-123",
                "provider_formatted_address": "1 Example Street, Madrid",
                "provider_latitude": "40.4168000",
                "provider_longitude": "-3.7038000",
                "provider_types": ["lodging"],
            },
        },
        format="json",
    )

    assert place_response.status_code == 201
    place = place_response.json()["place"]
    assert place["effective_latitude"] == "40.4168000"
    assert Place.objects.get(id=place["id"]).owner == user

    destination_response = client.post(
        f"/api/v1/trips/{trip.id}/destinations/",
        {
            "label": "Madrid",
            "country_code": "es",
            "place_id": place["id"],
            "sequence": 0,
        },
        format="json",
    )

    assert destination_response.status_code == 201
    assert destination_response.json()["country_code"] == "ES"
    assert destination_response.json()["source"] == "place"
    assert destination_response.json()["effective_longitude"] == "-3.7038000"

    map_response = client.get(f"/api/v1/trips/{trip.id}/map-data/")
    globe_response = client.get("/api/v1/trips/globe/")

    assert map_response.status_code == 200
    assert map_response.json()["places"][0]["label"] == "Main stay"
    assert map_response.json()["legacy_locations"][0]["id"] == str(legacy_item.id)
    assert map_response.json()["legacy_locations"][1]["id"] == str(
        name_only_legacy_item.id
    )
    assert map_response.json()["legacy_locations"][1]["latitude"] is None
    assert globe_response.status_code == 200
    assert globe_response.json()["trips"][0]["destinations"][0]["label"] == "Madrid"

    destination_patch = client.patch(
        f"/api/v1/trips/{trip.id}/destinations/{destination_response.json()['id']}/",
        {"label": "Madrid region"},
        format="json",
    )
    place_patch = client.patch(
        f"/api/v1/trips/{trip.id}/places/{place_response.json()['id']}/",
        {"label": "Primary stay"},
        format="json",
    )

    assert destination_patch.status_code == 200
    assert destination_patch.json()["label"] == "Madrid region"
    assert place_patch.status_code == 200
    assert place_patch.json()["label"] == "Primary stay"


@pytest.mark.django_db
def test_trip_place_url_verification_extracts_embedded_metadata_without_lookup():
    owner = User.objects.create_user(username="url-owner", password="Password123!")
    outsider = User.objects.create_user(username="url-outsider", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="URL verification")
    maps_url = (
        "https://www.google.com/maps/place/Travelodge+Valencia+Aeropuerto+Hotel/"
        "data=!3d39.4912340!4d-0.4743210"
    )

    response = auth_client(owner).post(
        f"/api/v1/trips/{trip.id}/places/verify-url/",
        {"maps_url": maps_url},
        format="json",
    )
    outsider_response = auth_client(outsider).post(
        f"/api/v1/trips/{trip.id}/places/verify-url/",
        {"maps_url": maps_url},
        format="json",
    )

    assert response.status_code == 200
    assert response.json() == {
        "provider": "google",
        "status": "coordinates",
        "name": "Travelodge Valencia Aeropuerto Hotel",
        "address": None,
        "latitude": "39.4912340",
        "longitude": "-0.4743210",
        "message": "Coordinates were extracted. Confirm the name and address before saving.",
    }
    assert outsider_response.status_code == 404


@pytest.mark.django_db
def test_trip_place_url_verification_normalizes_coordinate_precision():
    owner = User.objects.create_user(username="precision-owner", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Precision")

    response = auth_client(owner).post(
        f"/api/v1/trips/{trip.id}/places/verify-url/",
        {
            "maps_url": (
                "https://www.google.com/maps/place/Colosseum/"
                "data=!3d41.8902102!4d12.4922309"
            )
        },
        format="json",
    )

    assert response.status_code == 200
    assert response.json()["latitude"] == "41.8902102"
    assert response.json()["longitude"] == "12.4922309"


@pytest.mark.django_db
def test_trip_place_url_verification_explains_google_short_links():
    owner = User.objects.create_user(username="short-owner", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Short URL")

    response = auth_client(owner).post(
        f"/api/v1/trips/{trip.id}/places/verify-url/",
        {"maps_url": "https://maps.app.goo.gl/example"},
        format="json",
    )

    assert response.status_code == 200
    assert response.json()["status"] == "short_url"
    assert response.json()["latitude"] is None


@pytest.mark.django_db
def test_trip_place_url_verification_extracts_apple_address():
    owner = User.objects.create_user(username="apple-owner", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Apple URL")

    response = auth_client(owner).post(
        f"/api/v1/trips/{trip.id}/places/verify-url/",
        {
            "maps_url": (
                "https://maps.apple.com/?q=Colosseum&address="
                "Piazza%20del%20Colosseo%2C%20Rome&ll=41.8902,12.4922"
            )
        },
        format="json",
    )

    assert response.status_code == 200
    assert response.json()["provider"] == "apple"
    assert response.json()["name"] == "Colosseum"
    assert response.json()["address"] == "Piazza del Colosseo, Rome"
    assert response.json()["latitude"] == "41.8902000"


@pytest.mark.django_db
def test_provider_place_is_reused_without_overwriting_user_owned_name():
    user = User.objects.create_user(username="reuse", password="Password123!")
    first_trip = Trip.objects.create(owner=user, title="First")
    second_trip = Trip.objects.create(owner=user, title="Second")
    client = auth_client(user)
    payload = {
        "category": "venue",
        "place_input": {
            "name": "Original name",
            "provider": "google",
            "provider_place_id": "shared-google-id",
            "provider_formatted_address": "Old address",
            "provider_latitude": "41.0000000",
            "provider_longitude": "2.0000000",
        },
    }

    first_response = client.post(
        f"/api/v1/trips/{first_trip.id}/places/", payload, format="json"
    )
    payload["place_input"]["name"] = "Replacement provider name"
    payload["place_input"]["provider_formatted_address"] = "Refreshed address"
    second_response = client.post(
        f"/api/v1/trips/{second_trip.id}/places/", payload, format="json"
    )

    assert first_response.status_code == 201
    assert second_response.status_code == 201
    assert first_response.json()["place"]["id"] == second_response.json()["place"]["id"]
    place = Place.objects.get(id=first_response.json()["place"]["id"])
    assert place.name == "Original name"
    assert place.provider_formatted_address == "Refreshed address"
    assert place.provider_refreshed_at is not None


@pytest.mark.django_db
def test_trip_place_permissions_follow_existing_collaboration_roles():
    owner = User.objects.create_user(username="place-owner", password="Password123!")
    reader = User.objects.create_user(username="place-reader", password="Password123!")
    editor = User.objects.create_user(username="place-editor", password="Password123!")
    outsider = User.objects.create_user(username="place-outsider", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Shared map")
    TripMembership.objects.create(
        trip=trip, user=reader, role=TripMembership.Role.READER, invited_by=owner
    )
    TripMembership.objects.create(
        trip=trip, user=editor, role=TripMembership.Role.EDITOR, invited_by=owner
    )
    payload = {
        "category": "restaurant",
        "place_input": {
            "name": "Shared restaurant",
            "latitude": "40.0000000",
            "longitude": "20.0000000",
        },
    }

    reader_list = auth_client(reader).get(f"/api/v1/trips/{trip.id}/places/")
    reader_create = auth_client(reader).post(
        f"/api/v1/trips/{trip.id}/places/", payload, format="json"
    )
    editor_create = auth_client(editor).post(
        f"/api/v1/trips/{trip.id}/places/", payload, format="json"
    )
    outsider_list = auth_client(outsider).get(f"/api/v1/trips/{trip.id}/places/")
    trip_place_id = editor_create.json()["id"]
    editor_update = auth_client(editor).patch(
        f"/api/v1/trips/{trip.id}/places/{trip_place_id}/",
        {"place_updates": {"name": "Editor-updated restaurant"}},
        format="json",
    )
    reader_update = auth_client(reader).patch(
        f"/api/v1/trips/{trip.id}/places/{trip_place_id}/",
        {"label": "Reader change"},
        format="json",
    )
    reader_delete = auth_client(reader).delete(
        f"/api/v1/trips/{trip.id}/places/{trip_place_id}/"
    )

    assert reader_list.status_code == 200
    assert reader_create.status_code == 403
    assert editor_create.status_code == 201
    assert editor_update.status_code == 200
    assert editor_update.json()["place"]["name"] == "Editor-updated restaurant"
    assert reader_update.status_code == 403
    assert reader_delete.status_code == 403
    assert Place.objects.get(id=editor_create.json()["place"]["id"]).owner == owner
    assert outsider_list.status_code == 404


@pytest.mark.django_db
def test_trip_place_can_be_edited_and_removed_without_deleting_referenced_place():
    owner = User.objects.create_user(
        username="place-manager", password="Password123!"
    )
    trip = Trip.objects.create(owner=owner, title="Place library")
    place = Place.objects.create(
        owner=owner,
        name="Original venue",
        address="1 Original Street",
        latitude="40.0000000",
        longitude="20.0000000",
    )
    trip_place = TripPlace.objects.create(
        trip=trip,
        place=place,
        label="Original label",
        category=TripPlace.Category.VENUE,
    )
    timeline_item = TimelineItem.objects.create(
        trip=trip,
        type="activity",
        title="Visit venue",
        place=place,
    )
    client = auth_client(owner)

    update_response = client.patch(
        f"/api/v1/trips/{trip.id}/places/{trip_place.id}/",
        {
            "label": "Trip-specific label",
            "notes": "Meet beside the main entrance.",
            "category": "activity",
            "place_updates": {
                "name": "Corrected venue",
                "address": "2 Corrected Street",
                "locality_name": "Tirana",
                "country_code": "al",
                "latitude": "41.3275459123",
                "longitude": "19.8186987654",
            },
        },
        format="json",
    )

    assert update_response.status_code == 200
    assert update_response.json()["label"] == "Trip-specific label"
    assert update_response.json()["notes"] == "Meet beside the main entrance."
    assert update_response.json()["category"] == "activity"
    assert update_response.json()["place"]["id"] == str(place.id)
    assert update_response.json()["place"]["name"] == "Corrected venue"
    assert update_response.json()["place"]["effective_address"] == "2 Corrected Street"
    assert update_response.json()["place"]["effective_locality_name"] == "Tirana"
    assert update_response.json()["place"]["effective_country_code"] == "AL"
    assert update_response.json()["place"]["effective_latitude"] == "41.3275459"
    assert update_response.json()["place"]["effective_longitude"] == "19.8186988"
    place.refresh_from_db()
    assert place.name == "Corrected venue"
    assert place.address == "2 Corrected Street"
    timeline_item.refresh_from_db()
    assert timeline_item.place_id == place.id

    delete_response = client.delete(
        f"/api/v1/trips/{trip.id}/places/{trip_place.id}/"
    )

    assert delete_response.status_code == 204
    assert not TripPlace.objects.filter(id=trip_place.id).exists()
    assert Place.objects.filter(id=place.id).exists()
    timeline_item.refresh_from_db()
    assert timeline_item.place_id == place.id


@pytest.mark.django_db
def test_trip_place_update_protects_provider_identity_and_validates_coordinate_pair():
    owner = User.objects.create_user(
        username="provider-place-manager", password="Password123!"
    )
    trip = Trip.objects.create(owner=owner, title="Provider place library")
    place = Place.objects.create(
        owner=owner,
        name="Provider venue",
        provider=Place.Provider.GOOGLE,
        provider_place_id="original-provider-id",
        provider_formatted_address="Provider address",
        provider_latitude="41.1000000",
        provider_longitude="19.1000000",
        latitude="41.2000000",
        longitude="19.2000000",
    )
    trip_place = TripPlace.objects.create(trip=trip, place=place)
    client = auth_client(owner)
    url = f"/api/v1/trips/{trip.id}/places/{trip_place.id}/"

    provider_update = client.patch(
        url,
        {"place_updates": {"provider_place_id": "replacement-provider-id"}},
        format="json",
    )
    incomplete_coordinates = client.patch(
        url,
        {"place_updates": {"latitude": "41.3000000"}},
        format="json",
    )
    clear_coordinates = client.patch(
        url,
        {"place_updates": {"latitude": None, "longitude": None}},
        format="json",
    )

    assert provider_update.status_code == 400
    assert incomplete_coordinates.status_code == 400
    assert clear_coordinates.status_code == 200
    assert clear_coordinates.json()["place"]["effective_latitude"] == "41.1000000"
    assert clear_coordinates.json()["place"]["effective_longitude"] == "19.1000000"
    place.refresh_from_db()
    assert place.provider == Place.Provider.GOOGLE
    assert place.provider_place_id == "original-provider-id"
    assert place.latitude is None
    assert place.longitude is None


@pytest.mark.django_db
def test_place_coordinates_round_google_precision_and_allow_full_longitude():
    owner = User.objects.create_user(
        username="coordinate-owner", password="Password123!"
    )
    trip = Trip.objects.create(owner=owner, title="Coordinate trip")

    response = auth_client(owner).post(
        f"/api/v1/trips/{trip.id}/places/",
        {
            "category": "venue",
            "place_input": {
                "name": "Google point",
                "provider": "google",
                "provider_place_id": "google-coordinate-id",
                "provider_latitude": "41.403379923456",
                "provider_longitude": "-122.03118004999",
            },
        },
        format="json",
    )

    assert response.status_code == 201
    place = response.json()["place"]
    assert place["provider_latitude"] == "41.4033799"
    assert place["provider_longitude"] == "-122.0311800"
    assert place["effective_latitude"] == "41.4033799"
    assert place["effective_longitude"] == "-122.0311800"


@pytest.mark.django_db
def test_dashboard_derives_today_and_lodging_without_persisted_summary_fields():
    user = User.objects.create_user(username="live-dashboard", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Live trip", timezone="Europe/Madrid")
    lodging = TimelineItem.objects.create(
        trip=trip,
        type="hotel",
        title="Central hotel",
        start_at=datetime(2026, 7, 16, 14, 0, tzinfo=dt_timezone.utc),
    )

    response = auth_client(user).get(
        f"/api/v1/trips/{trip.id}/dashboard/?date=2026-07-16&timezone=Europe/Madrid"
    )

    assert response.status_code == 200
    assert response.json()["date"] == "2026-07-16"
    assert response.json()["timezone"] == "Europe/Madrid"
    assert response.json()["today_items"][0]["id"] == str(lodging.id)
    assert response.json()["current_lodging"]["id"] == str(lodging.id)


@pytest.mark.django_db
def test_timeline_item_rejects_place_owned_by_another_trip_owner():
    owner = User.objects.create_user(username="timeline-place", password="Password123!")
    other = User.objects.create_user(username="other-place", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Own trip")
    place = Place.objects.create(owner=other, name="Not available")

    response = auth_client(owner).post(
        f"/api/v1/trips/{trip.id}/timeline/",
        {"title": "Museum", "type": "activity", "place": str(place.id)},
        format="json",
    )

    assert response.status_code == 400
    assert response.json()["errors"]["place"] == [
        "Place is not available for this trip."
    ]


@pytest.mark.django_db
def test_destination_candidates_only_include_confirmed_timeline_places():
    owner = User.objects.create_user(username="candidate-owner", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Candidate trip")
    endpoint = Place.objects.create(
        owner=owner,
        name="Valencia Airport",
        locality_name="Valencia",
        country_code="ES",
        latitude="39.4893000",
        longitude="-0.4816000",
    )
    unassigned = Place.objects.create(
        owner=owner,
        name="Possible restaurant",
        locality_name="Madrid",
        country_code="ES",
        latitude="40.4168000",
        longitude="-3.7038000",
    )
    TripPlace.objects.create(trip=trip, place=endpoint, category="airport")
    TripPlace.objects.create(trip=trip, place=unassigned, category="restaurant", sequence=1)
    TimelineItem.objects.create(
        trip=trip,
        type="flight",
        title="Arrive in Valencia",
        place=endpoint,
        destination_place=endpoint,
    )

    client = auth_client(owner)
    response = client.get(f"/api/v1/trips/{trip.id}/destination-candidates/")

    assert response.status_code == 200
    assert response.json() == [
        {
            "place_id": str(endpoint.id),
            "label": "Valencia",
            "country_code": "ES",
            "latitude": "39.4893000",
            "longitude": "-0.4816000",
            "source_place_name": "Valencia Airport",
        }
    ]

    confirm_response = client.post(
        f"/api/v1/trips/{trip.id}/destinations/",
        {
            "place_id": str(endpoint.id),
            "label": "Valencia",
            "country_code": "ES",
            "source": "place",
        },
        format="json",
    )
    assert confirm_response.status_code == 201
    assert client.get(f"/api/v1/trips/{trip.id}/destination-candidates/").json() == []


@pytest.mark.django_db
@override_settings(
    WEATHER_PROVIDER_URL="https://weather.example/forecast",
    WEATHER_ATTRIBUTION_URL="https://weather.example/",
    WEATHER_CACHE_SECONDS=1800,
)
def test_trip_weather_uses_confirmed_coordinates_and_cache(monkeypatch):
    user = User.objects.create_user(username="weather", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Weather trip", timezone="Europe/Madrid")
    TripDestination.objects.create(
        trip=trip,
        label="Madrid",
        latitude="40.4168000",
        longitude="-3.7038000",
    )
    calls = []

    class ProviderResponse:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def read(self):
            return json.dumps(
                {
                    "current": {
                        "temperature_2m": 18.4,
                        "apparent_temperature": 17.9,
                        "weather_code": 1,
                        "wind_speed_10m": 8.2,
                        "time": "2026-07-16T15:00",
                    },
                    "current_units": {
                        "temperature_2m": "°C",
                        "wind_speed_10m": "km/h",
                    },
                }
            ).encode()

    def fake_urlopen(request, timeout):
        calls.append((request.full_url, timeout))
        return ProviderResponse()

    cache.clear()
    monkeypatch.setattr("apps.trips.services.weather.urlopen", fake_urlopen)
    client = auth_client(user)

    first = client.get(f"/api/v1/trips/{trip.id}/weather/")
    second = client.get(f"/api/v1/trips/{trip.id}/weather/")

    assert first.status_code == 200
    assert first.json()["status"] == "ready"
    assert first.json()["cache_status"] == "miss"
    assert first.json()["location"]["source"]["label"] == "Madrid"
    assert first.json()["current"]["temperature"] == 18.4
    assert second.json()["cache_status"] == "hit"
    assert len(calls) == 1
    assert "latitude=40.4168000" in calls[0][0]


@pytest.mark.django_db
def test_trip_weather_without_coordinates_is_explicitly_unavailable():
    user = User.objects.create_user(username="no-weather", password="Password123!")
    trip = Trip.objects.create(owner=user, title="No located records")

    response = auth_client(user).get(f"/api/v1/trips/{trip.id}/weather/")

    assert response.status_code == 200
    assert response.json()["status"] == "unavailable"
    assert response.json()["reason"] == "no_location"


def _create_plan(client, trip, payload):
    response = client.post(f"/api/v1/trips/{trip.id}/plans/", payload, format="json")
    assert response.status_code == 201, response.content
    return response.json()


def _dashboard(client, trip, day):
    response = client.get(
        f"/api/v1/trips/{trip.id}/dashboard/?date={day}&timezone=Europe/Madrid"
    )
    assert response.status_code == 200, response.content
    return response.json()


@pytest.mark.django_db
def test_dashboard_lodging_covers_every_night_of_a_stay():
    user = User.objects.create_user(username="mid-stay", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Valencia", timezone="Europe/Madrid")
    client = auth_client(user)
    _create_plan(client, trip, {
        "type": "hotel",
        "location_name": "Hotel Caro",
        "address": "Carrer de l'Almirall 14",
        "start_at": "2026-10-31T15:00:00+01:00",
        "end_at": "2026-11-04T11:00:00+01:00",
    })

    for day in ("2026-10-31", "2026-11-02", "2026-11-04"):
        lodging = _dashboard(client, trip, day)
        assert lodging["current_lodging"]["location_name"] == "Hotel Caro", day
        assert lodging["current_lodging"]["occurrence_kind"] == "check_in"
        assert lodging["current_lodging_check_out_at"] == "2026-11-04T10:00:00Z"

    after = _dashboard(client, trip, "2026-11-05")
    assert after["current_lodging"] is None
    assert after["current_lodging_check_out_at"] is None


@pytest.mark.django_db
def test_dashboard_lodging_prefers_the_stay_checked_into_on_a_changeover_day():
    user = User.objects.create_user(username="changeover", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Spain", timezone="Europe/Madrid")
    client = auth_client(user)
    _create_plan(client, trip, {
        "type": "hotel",
        "location_name": "Valencia hotel",
        "start_at": "2026-10-31T15:00:00+01:00",
        "end_at": "2026-11-04T11:00:00+01:00",
    })
    _create_plan(client, trip, {
        "type": "hotel",
        "location_name": "Madrid hotel",
        "start_at": "2026-11-04T15:00:00+01:00",
        "end_at": "2026-11-06T11:00:00+01:00",
    })

    assert _dashboard(client, trip, "2026-11-04")["current_lodging"]["location_name"] == "Madrid hotel"
    assert _dashboard(client, trip, "2026-11-03")["current_lodging"]["location_name"] == "Valencia hotel"


@pytest.mark.django_db
def test_dashboard_lodging_without_check_out_counts_on_check_in_day_only():
    user = User.objects.create_user(username="open-stay", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Open", timezone="Europe/Madrid")
    client = auth_client(user)
    _create_plan(client, trip, {
        "type": "hotel",
        "location_name": "Somewhere",
        "start_at": "2026-11-01T15:00:00+01:00",
    })

    assert _dashboard(client, trip, "2026-11-01")["current_lodging"]["location_name"] == "Somewhere"
    assert _dashboard(client, trip, "2026-11-02")["current_lodging"] is None


@pytest.mark.django_db
def test_dashboard_alerts_cover_today_and_tomorrow_only():
    user = User.objects.create_user(username="alerts", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Alerts", timezone="Europe/Madrid")
    client = auth_client(user)
    # Today: a 30-minute gap between two located items, and one without a place.
    _create_plan(client, trip, {
        "type": "activity", "location_name": "Museum",
        "start_at": "2026-11-03T10:00:00+01:00", "end_at": "2026-11-03T13:00:00+01:00",
    })
    _create_plan(client, trip, {
        "type": "restaurant", "location_name": "Lunch spot",
        "start_at": "2026-11-03T13:30:00+01:00", "end_at": "2026-11-03T15:00:00+01:00",
    })
    _create_plan(client, trip, {
        "type": "event", "title_override": "Show tonight",
        "start_at": "2026-11-03T21:00:00+01:00",
    })
    # Tomorrow: missing a place. The day after: missing a place too.
    _create_plan(client, trip, {
        "type": "event", "title_override": "Tomorrow tour",
        "start_at": "2026-11-04T10:00:00+01:00",
    })
    _create_plan(client, trip, {
        "type": "restaurant", "title_override": "Last dinner",
        "start_at": "2026-11-05T20:30:00+01:00",
    })
    # Undated, so it belongs to no day at all.
    _create_plan(client, trip, {"type": "activity", "title_override": "Some day"})

    data = _dashboard(client, trip, "2026-11-03")
    alerts = data["alerts"]

    assert alerts["start_date"] == "2026-11-03"
    assert alerts["end_date"] == "2026-11-04"
    assert [warning["text"] for warning in alerts["missing_information"]] == [
        "Show tonight is missing a location.",
        "Tomorrow tour is missing a location.",
    ]
    assert all(warning["item_id"] for warning in alerts["missing_information"])
    assert [warning["minutes"] for warning in alerts["tight_gap_warnings"]] == [30]
    # The trip-wide summary is unchanged and still lists everything.
    assert any("Last dinner" in text for text in data["summary"]["missing_information"])
    assert any("Some day" in text for text in data["summary"]["missing_information"])


def _place_ref(name, locality, category, lat, lng):
    return {
        "place_input": {
            "name": name, "locality_name": locality, "country_code": "ES",
            "latitude": f"{lat:.6f}", "longitude": f"{lng:.6f}", "provider": "custom",
        },
        "category": category,
    }


def _seed_valencia_to_madrid(client, trip):
    _create_plan(client, trip, {
        "type": "hotel",
        "location_ref": _place_ref("Hotel Caro", "Valencia", "hotel", 39.4765, -0.3747),
        "start_at": "2026-10-31T15:00:00+01:00",
        "end_at": "2026-11-04T11:00:00+01:00",
    })
    _create_plan(client, trip, {
        "type": "train",
        "reference_code": "AVE 5121",
        "legs": [{
            "sequence": 0,
            "depart_at": "2026-11-04T12:10:00+01:00",
            "arrive_at": "2026-11-04T13:57:00+01:00",
            "origin_ref": _place_ref("València Joaquín Sorolla", "Valencia", "station", 39.46, -0.3839),
            "destination_ref": _place_ref("Madrid Atocha", "Madrid", "station", 40.4065, -3.6895),
        }],
    })


@pytest.mark.django_db
def test_dashboard_current_city_follows_arrivals_not_departures():
    from unittest import mock

    user = User.objects.create_user(username="where-am-i", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Spain", timezone="Europe/Madrid")
    client = auth_client(user)
    _seed_valencia_to_madrid(client, trip)

    def city_at(moment):
        with mock.patch("django.utils.timezone.now", return_value=moment):
            day = moment.astimezone(dt_timezone(timedelta(hours=1))).date().isoformat()
            return _dashboard(client, trip, day)["current_city"]

    # Staying in Valencia.
    assert city_at(datetime(2026, 11, 2, 10, 0, tzinfo=dt_timezone.utc)) == "Valencia"
    # On the train: the departure says where you left, so still Valencia.
    assert city_at(datetime(2026, 11, 4, 12, 0, tzinfo=dt_timezone.utc)) == "Valencia"
    # Arrived.
    assert city_at(datetime(2026, 11, 4, 14, 0, tzinfo=dt_timezone.utc)) == "Madrid"


@pytest.mark.django_db
def test_dashboard_current_city_is_only_given_for_today():
    from unittest import mock

    user = User.objects.create_user(username="not-today", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Spain", timezone="Europe/Madrid")
    client = auth_client(user)
    _seed_valencia_to_madrid(client, trip)

    with mock.patch("django.utils.timezone.now", return_value=datetime(2026, 11, 2, 10, 0, tzinfo=dt_timezone.utc)):
        assert _dashboard(client, trip, "2026-11-05")["current_city"] is None


@pytest.mark.django_db
def test_dashboard_next_item_and_tomorrow_items():
    from unittest import mock

    user = User.objects.create_user(username="next-up", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Spain", timezone="Europe/Madrid")
    client = auth_client(user)
    _seed_valencia_to_madrid(client, trip)

    # Evening of 3 Nov: nothing left today, so Next up is tomorrow's train.
    with mock.patch("django.utils.timezone.now", return_value=datetime(2026, 11, 3, 21, 0, tzinfo=dt_timezone.utc)):
        data = _dashboard(client, trip, "2026-11-03")

    assert data["next_item"]["occurrence_kind"] == "check_out"
    assert data["next_item"]["reference_code"] is None
    tomorrow = [(item["type"], item["occurrence_kind"]) for item in data["tomorrow_items"]]
    assert tomorrow == [("hotel", "check_out"), ("train", "departure"), ("train", "arrival")]
    train = next(item for item in data["tomorrow_items"] if item["type"] == "train")
    assert train["reference_code"] == "AVE 5121"
    assert data["today_items"] == []


def _search(client, query):
    response = client.get("/api/v1/trips/search/", {"q": query})
    assert response.status_code == 200, response.content
    return response.json()


def _found_titles(data):
    return {result["title"] for group in data["groups"] for result in group["results"]}


@pytest.fixture
def search_world():
    """Two people, each with a trip; Ana's is shared with Ben as a reader."""
    ana = User.objects.create_user(username="ana-search", password="Password123!")
    ben = User.objects.create_user(username="ben-search", password="Password123!")
    eve = User.objects.create_user(username="eve-search", password="Password123!")
    ana_trip = Trip.objects.create(owner=ana, title="Spain", main_location="Valencia", start_date=date(2026, 11, 3))
    ben_trip = Trip.objects.create(owner=ben, title="Rome", main_location="Rome", start_date=date(2026, 11, 15))
    TripMembership.objects.create(trip=ana_trip, user=ben, role=TripMembership.Role.READER)
    ana_client = auth_client(ana)
    _create_plan(ana_client, ana_trip, {
        "type": "flight",
        "provider_name": "Wizz Air",
        "reference_code": "W6 4421",
        "legs": [{
            "sequence": 0,
            "depart_at": "2026-11-03T09:10:00+01:00",
            "arrive_at": "2026-11-03T11:40:00+01:00",
            "origin_ref": _place_ref("Tirana International Airport", "Tirana", "airport", 41.4147, 19.7206),
            "destination_ref": _place_ref("Valencia Airport", "Valencia", "airport", 39.4893, -0.4816),
        }],
    })
    _create_plan(ana_client, ana_trip, {
        "type": "train",
        "legs": [{
            "sequence": 0,
            "provider_name": "Renfe",
            "reference_code": "AVE5121",
            "depart_at": "2026-11-04T12:10:00+01:00",
            "origin_ref": _place_ref("València Joaquín Sorolla", "Valencia", "station", 39.46, -0.3839),
            "destination_ref": _place_ref("Madrid Atocha", "Madrid", "station", 40.4065, -3.6895),
        }],
    })
    _create_plan(ana_client, ana_trip, {
        "type": "activity",
        "start_at": "2026-11-05T10:00:00+01:00",
        "location_ref": _place_ref("Museo del Prado", "Madrid", "activity", 40.4138, -3.6921),
    })
    _create_plan(auth_client(ben), ben_trip, {
        "type": "event",
        "title_override": "Vatican Museums",
        "reference_code": "VAT-9921",
        "start_at": "2026-11-16T09:00:00+01:00",
    })
    return {"ana": ana, "ben": ben, "eve": eve, "ana_trip": ana_trip, "ben_trip": ben_trip}


@pytest.mark.django_db
def test_search_finds_a_booking_by_reference_and_opens_its_first_moment(search_world):
    data = _search(auth_client(search_world["ana"]), "w64421")

    assert len(data["groups"]) == 1
    result = data["groups"][0]["results"][0]
    assert result["title"] == "Tirana to Valencia flight"
    assert result["matched_field"] == "reference"
    assert result["matched_value"] == "W6 4421"
    item = TimelineItem.objects.get(id=result["item_id"])
    assert item.occurrence_kind == "departure"
    assert str(item.trip_id) == data["groups"][0]["trip"]["id"]


@pytest.mark.django_db
def test_search_matches_leg_references_providers_and_places(search_world):
    client = auth_client(search_world["ana"])

    leg_reference = _search(client, "AVE 5121")["groups"][0]["results"][0]
    assert (leg_reference["type"], leg_reference["matched_field"]) == ("train", "reference")

    provider = _search(client, "renfe")["groups"][0]["results"][0]
    assert (provider["matched_field"], provider["matched_value"]) == ("provider", "Renfe")

    # The generated title already names the place, so it matches as a title.
    place = _search(client, "Prado")["groups"][0]["results"][0]
    assert place["type"] == "activity"
    assert "Prado" in place["matched_value"]

    # A place that is in no title: the station's town is matched on the place.
    station = _search(client, "Sorolla")["groups"][0]["results"][0]
    assert (station["type"], station["matched_field"]) == ("train", "place")


@pytest.mark.django_db
def test_search_still_finds_trips_by_title_and_location(search_world):
    data = _search(auth_client(search_world["ana"]), "Valencia")

    group = data["groups"][0]
    assert group["trip"]["title"] == "Spain"
    assert group["trip_matched"] is True
    assert "Tirana to Valencia flight" in _found_titles(data)


@pytest.mark.django_db
def test_search_reader_sees_shared_trips_and_their_own_only(search_world):
    ben = auth_client(search_world["ben"])

    # Ana's trip is shared with Ben as a reader: its bookings are found.
    assert "Tirana to Valencia flight" in _found_titles(_search(ben, "W6 4421"))
    # Ben's own trip too.
    assert "Vatican Museums" in _found_titles(_search(ben, "VAT"))


@pytest.mark.django_db
def test_search_never_shows_another_users_bookings(search_world):
    ana = auth_client(search_world["ana"])
    eve = auth_client(search_world["eve"])

    # Ana is not on Ben's trip.
    assert _search(ana, "VAT-9921")["groups"] == []
    assert _search(ana, "Rome")["groups"] == []
    # Eve is on nobody's trip.
    for query in ("W6 4421", "Renfe", "Prado", "Valencia", "Vatican"):
        assert _search(eve, query)["groups"] == [], query


@pytest.mark.django_db
def test_search_needs_two_characters_and_a_login(search_world):
    assert _search(auth_client(search_world["ana"]), " W ")["groups"] == []
    assert APIClient().get("/api/v1/trips/search/", {"q": "W6"}).status_code == 401
