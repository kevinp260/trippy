from datetime import datetime, timedelta, timezone as dt_timezone
from zoneinfo import ZoneInfo

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.trips.models import Place, Trip, TripPlace
from apps.sharing.models import TripMembership

from .models import TimelineItem, TimelinePlan

User = get_user_model()


def auth_client(user):
    client = APIClient()
    token = RefreshToken.for_user(user)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
    return client


@pytest.mark.django_db
def test_user_can_create_incomplete_timeline_item():
    user = User.objects.create_user(username="alice", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Summer Trip")
    client = auth_client(user)

    response = client.post(
        f"/api/v1/trips/{trip.id}/timeline/",
        {
            "title": "Book museum later",
            "type": "reminder",
        },
        format="json",
    )

    assert response.status_code == 201
    body = response.json()
    assert body["title"] == "Book museum later"
    assert body["type"] == "reminder"
    assert body["start_at"] is None
    assert TimelineItem.objects.filter(trip=trip).count() == 1


@pytest.mark.django_db
def test_timeline_response_is_sorted_and_contains_gap_metadata():
    user = User.objects.create_user(username="bob", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Rome Weekend")
    now = timezone.now().replace(minute=0, second=0, microsecond=0)

    flight = TimelineItem.objects.create(
        trip=trip,
        type="flight",
        title="Flight to Rome",
        start_at=now,
        end_at=now + timedelta(hours=2),
    )
    event = TimelineItem.objects.create(
        trip=trip,
        type="event",
        title="Concert entry",
        be_there_at=now + timedelta(hours=2, minutes=45),
    )
    hotel = TimelineItem.objects.create(
        trip=trip,
        type="hotel",
        title="Hotel check-in",
        start_at=now + timedelta(hours=5, minutes=30),
    )
    reminder = TimelineItem.objects.create(
        trip=trip,
        type="reminder",
        title="Ask about late checkout",
        manual_order=2,
    )

    response = auth_client(user).get(f"/api/v1/trips/{trip.id}/timeline/")

    assert response.status_code == 200
    items = response.json()["items"]
    assert [item["id"] for item in items] == [
        str(flight.id),
        str(event.id),
        str(hotel.id),
        str(reminder.id),
    ]
    assert items[0]["gap_after"]["minutes"] == 45
    assert items[0]["gap_after"]["label"] == "tight"
    assert items[1]["gap_after"]["minutes"] == 165
    assert items[1]["gap_after"]["label"] == "free_time"
    assert items[3]["gap_after"] is None


@pytest.mark.django_db
def test_timeline_response_supports_search_and_filters():
    user = User.objects.create_user(username="cora", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Berlin")
    matching_item = TimelineItem.objects.create(
        trip=trip,
        type="flight",
        title="Morning flight to Berlin",
        status="booked",
        provider_name="Lufthansa",
    )
    TimelineItem.objects.create(
        trip=trip,
        type="hotel",
        title="Hotel check-in",
        status="planned",
    )
    matching_item.links.create(
        label="Ticket",
        url="https://example.com/ticket",
        link_type="ticket",
    )

    response = auth_client(user).get(
        f"/api/v1/trips/{trip.id}/timeline/?q=berlin&type=flight&status=booked&has_links=true"
    )

    assert response.status_code == 200
    items = response.json()["items"]
    assert len(items) == 1
    assert items[0]["id"] == str(matching_item.id)


@pytest.mark.django_db
def test_timeline_query_serializer_keeps_optional_boolean_filters_absent():
    from .serializers import TimelineQuerySerializer

    serializer = TimelineQuerySerializer(data={"view": "chronological"})
    serializer.is_valid(raise_exception=True)

    assert serializer.validated_data == {"view": "chronological"}


@pytest.mark.django_db
def test_today_endpoint_returns_items_for_requested_local_date():
    user = User.objects.create_user(username="dina", password="Password123!")
    trip = Trip.objects.create(
        owner=user, title="Madrid Sprint", timezone="Europe/Madrid"
    )

    TimelineItem.objects.create(
        trip=trip,
        type="event",
        title="Tonight concert",
        start_at=datetime(2026, 6, 16, 18, 0, tzinfo=dt_timezone.utc),
    )
    tomorrow_item = TimelineItem.objects.create(
        trip=trip,
        type="hotel",
        title="Tomorrow check-in",
        start_at=datetime(2026, 6, 17, 10, 0, tzinfo=dt_timezone.utc),
    )

    response = auth_client(user).get(
        "/api/v1/timeline-items/today/?date=2026-06-16&timezone=Europe/Madrid"
    )

    assert response.status_code == 200
    body = response.json()
    assert body["date"] == "2026-06-16"
    assert [item["title"] for item in body["items"]] == ["Tonight concert"]
    assert str(tomorrow_item.id) not in {item["id"] for item in body["items"]}


@pytest.mark.django_db
def test_user_can_create_multi_leg_travel_plan_with_timeline_occurrences():
    user = User.objects.create_user(username="multi", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Spain")
    client = auth_client(user)
    base = timezone.now().replace(minute=0, second=0, microsecond=0)

    response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "flight",
            "status": "booked",
            "payment_status": "paid",
            "legs": [
                {
                    "sequence": 0,
                    "origin_name": "Tirana",
                    "destination_name": "Madrid",
                    "be_there_at": (base + timedelta(hours=1)).isoformat(),
                    "depart_at": (base + timedelta(hours=2)).isoformat(),
                    "arrive_at": (base + timedelta(hours=5)).isoformat(),
                    "depart_location_name": "Tirana International Airport",
                    "arrive_location_name": "Madrid-Barajas",
                },
                {
                    "sequence": 1,
                    "origin_name": "Madrid",
                    "destination_name": "Tirana",
                    "depart_at": (base + timedelta(days=4, hours=8)).isoformat(),
                    "arrive_at": (base + timedelta(days=4, hours=11)).isoformat(),
                },
            ],
        },
        format="json",
    )

    assert response.status_code == 201
    body = response.json()
    # The legs name the route; one that comes back is titled as a return.
    assert body["display_title"] == "Tirana to Madrid return flight"
    assert len(body["legs"]) == 2
    assert [item["occurrence_kind"] for item in body["timeline_items"]] == [
        "departure",
        "arrival",
        "departure",
        "arrival",
    ]
    assert body["timeline_items"][0]["display_title"] == "Tirana to Madrid flight"
    assert body["timeline_items"][1]["display_title"] == "Arrive in Madrid"
    assert TimelineItem.objects.filter(plan_id=body["id"]).count() == 4

    timeline_response = client.get(f"/api/v1/trips/{trip.id}/timeline/")
    assert timeline_response.status_code == 200
    timeline_items = timeline_response.json()["items"]
    assert timeline_items[0]["occurrence_kind"] == "departure"
    assert timeline_items[1]["occurrence_kind"] == "arrival"
    assert timeline_items[0]["gap_after"] is None
    assert timeline_items[1]["gap_after"]["label"] == "free_time"


@pytest.mark.django_db
def test_completing_travel_arrival_completes_departure_and_survives_plan_sync():
    user = User.objects.create_user(username="arrival-status", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Spain")
    client = auth_client(user)
    base = timezone.now().replace(minute=0, second=0, microsecond=0)

    response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "flight",
            "status": "booked",
            "legs": [
                {
                    "sequence": 0,
                    "origin_name": "Tirana",
                    "destination_name": "Madrid",
                    "depart_at": (base + timedelta(hours=2)).isoformat(),
                    "arrive_at": (base + timedelta(hours=5)).isoformat(),
                },
            ],
        },
        format="json",
    )

    assert response.status_code == 201
    body = response.json()
    plan_id = body["id"]
    departure_id = body["timeline_items"][0]["id"]
    arrival_id = body["timeline_items"][1]["id"]

    arrival_patch = client.patch(
        f"/api/v1/timeline-items/{arrival_id}/",
        {"status": "completed"},
        format="json",
    )

    assert arrival_patch.status_code == 200
    assert TimelineItem.objects.get(id=departure_id).status == "completed"
    assert TimelineItem.objects.get(id=arrival_id).status == "completed"

    plan_patch = client.patch(
        f"/api/v1/timeline-plans/{plan_id}/",
        {"provider_name": "Air Albania"},
        format="json",
    )

    assert plan_patch.status_code == 200
    statuses = {
        item["occurrence_kind"]: item["status"]
        for item in plan_patch.json()["timeline_items"]
    }
    assert statuses["departure"] == "completed"
    assert statuses["arrival"] == "completed"


@pytest.mark.django_db
def test_completing_travel_departure_leaves_arrival_pending():
    user = User.objects.create_user(username="departure-status", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Spain")
    client = auth_client(user)
    base = timezone.now().replace(minute=0, second=0, microsecond=0)

    response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "flight",
            "status": "booked",
            "legs": [
                {
                    "sequence": 0,
                    "origin_name": "Tirana",
                    "destination_name": "Madrid",
                    "depart_at": (base + timedelta(hours=2)).isoformat(),
                    "arrive_at": (base + timedelta(hours=5)).isoformat(),
                },
            ],
        },
        format="json",
    )

    assert response.status_code == 201
    departure_id = response.json()["timeline_items"][0]["id"]
    arrival_id = response.json()["timeline_items"][1]["id"]

    departure_patch = client.patch(
        f"/api/v1/timeline-items/{departure_id}/",
        {"status": "completed"},
        format="json",
    )

    assert departure_patch.status_code == 200
    assert TimelineItem.objects.get(id=departure_id).status == "completed"
    assert TimelineItem.objects.get(id=arrival_id).status == "booked"


@pytest.mark.django_db
def test_travel_plan_resolves_structured_endpoints_and_attaches_them_to_trip():
    user = User.objects.create_user(username="structured", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Structured Spain")

    response = auth_client(user).post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "flight",
            "legs": [
                {
                    "sequence": 0,
                    "origin_ref": {
                        "category": "airport",
                        "place_input": {
                            "name": "Tirana International Airport",
                            "locality_name": "Tirana",
                            "country_code": "AL",
                            "latitude": "41.4191320",
                            "longitude": "19.7137030",
                        },
                    },
                    "destination_ref": {
                        "category": "airport",
                        "place_input": {
                            "name": "Valencia Airport",
                            "locality_name": "Valencia",
                            "country_code": "ES",
                            "latitude": "39.4893000",
                            "longitude": "-0.4816000",
                        },
                    },
                }
            ],
        },
        format="json",
    )

    assert response.status_code == 201
    body = response.json()
    leg = body["legs"][0]
    assert leg["origin_place"] is not None
    assert leg["destination_place"] is not None
    assert TripPlace.objects.filter(trip=trip).count() == 2
    occurrences = body["timeline_items"]
    assert occurrences[0]["place"] == leg["origin_place"]
    assert occurrences[1]["place"] == leg["destination_place"]
    assert occurrences[0]["display_title"] == "Tirana to Valencia flight"
    assert occurrences[1]["display_title"] == "Arrive in Valencia"
    assert Place.objects.filter(owner=user).count() == 2


@pytest.mark.django_db
def test_repeated_custom_endpoints_reuse_saved_trip_places():
    user = User.objects.create_user(username="deduplicated", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Return flight")
    tirana = {
        "name": "Tirana International Airport",
        "latitude": "41.4191320",
        "longitude": "19.7137030",
    }
    valencia = {
        "name": "Valencia Airport",
        "latitude": "39.4880130",
        "longitude": "-0.4809140",
    }

    response = auth_client(user).post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "flight",
            "legs": [
                {
                    "sequence": 0,
                    "origin_ref": {"category": "airport", "place_input": tirana},
                    "destination_ref": {
                        "category": "airport",
                        "place_input": valencia,
                    },
                },
                {
                    "sequence": 1,
                    "origin_ref": {
                        "category": "airport",
                        "place_input": valencia,
                    },
                    "destination_ref": {
                        "category": "airport",
                        "place_input": {
                            **tirana,
                            "name": "  tirana   international airport  ",
                        },
                    },
                },
            ],
        },
        format="json",
    )

    assert response.status_code == 201
    legs = response.json()["legs"]
    assert legs[0]["origin_place"] == legs[1]["destination_place"]
    assert legs[0]["destination_place"] == legs[1]["origin_place"]
    assert Place.objects.filter(owner=user).count() == 2
    assert TripPlace.objects.filter(trip=trip).count() == 2


@pytest.mark.django_db
def test_custom_places_with_same_name_and_different_coordinates_remain_distinct():
    user = User.objects.create_user(username="distinct-places", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Two terminals")

    response = auth_client(user).post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "transport",
            "origin_ref": {
                "place_input": {
                    "name": "Central Station",
                    "latitude": "40.0000000",
                    "longitude": "20.0000000",
                }
            },
            "destination_ref": {
                "place_input": {
                    "name": "Central Station",
                    "latitude": "41.0000000",
                    "longitude": "21.0000000",
                }
            },
        },
        format="json",
    )

    assert response.status_code == 201
    assert response.json()["origin_place"] != response.json()["destination_place"]
    assert Place.objects.filter(owner=user).count() == 2


@pytest.mark.django_db
def test_hotel_plan_generates_check_in_and_check_out_points_only():
    user = User.objects.create_user(username="stay", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Madrid")
    client = auth_client(user)
    check_in = timezone.now().replace(minute=0, second=0, microsecond=0)
    check_out = check_in + timedelta(days=3)

    response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "hotel",
            "location_name": "Atocha Stay",
            "start_at": check_in.isoformat(),
            "end_at": check_out.isoformat(),
            "status": "booked",
        },
        format="json",
    )

    assert response.status_code == 201
    items = response.json()["timeline_items"]
    assert [item["occurrence_kind"] for item in items] == ["check_in", "check_out"]
    assert items[0]["display_title"] == "Check in at Atocha Stay"
    assert items[1]["display_title"] == "Check out from Atocha Stay"
    assert items[0]["end_at"] is None
    assert items[1]["start_at"] == check_out.isoformat().replace("+00:00", "Z")


@pytest.mark.django_db
def test_single_occurrence_plan_uses_custom_title_in_timeline():
    user = User.objects.create_user(username="event-title", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Madrid")
    client = auth_client(user)

    response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "event",
            "title_override": "Prado visit",
            "location_name": "Museo del Prado",
        },
        format="json",
    )

    assert response.status_code == 201
    body = response.json()
    assert body["display_title"] == "Prado visit"
    assert len(body["timeline_items"]) == 1
    assert body["timeline_items"][0]["display_title"] == "Prado visit"


@pytest.mark.django_db
def test_new_event_plan_requires_a_user_title():
    user = User.objects.create_user(username="event-title-required", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Madrid")

    response = auth_client(user).post(
        f"/api/v1/trips/{trip.id}/plans/",
        {"type": "event", "location_name": "Museo del Prado"},
        format="json",
    )

    assert response.status_code == 400
    assert response.json()["errors"]["title_override"] == [
        "Enter a title for this event."
    ]


@pytest.mark.django_db
def test_single_occurrence_item_inherits_plan_custom_title_without_backfill():
    user = User.objects.create_user(
        username="event-title-existing", password="Password123!"
    )
    trip = Trip.objects.create(owner=user, title="Madrid")
    plan = TimelinePlan.objects.create(
        trip=trip,
        type="event",
        title_override="Prado visit",
        location_name="Museo del Prado",
    )
    item = TimelineItem.objects.create(
        trip=trip,
        plan=plan,
        type="event",
        occurrence_kind="event",
        title="Event at Museo del Prado",
        location_name="Museo del Prado",
    )

    assert item.display_title == "Prado visit"


@pytest.mark.django_db
def test_hotel_plan_exposes_window_metadata_on_occurrences():
    user = User.objects.create_user(username="stay-window", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Madrid")
    client = auth_client(user)
    check_in = timezone.now().replace(minute=0, second=0, microsecond=0)
    check_out = check_in + timedelta(days=2, hours=18)
    check_in_until = check_in + timedelta(hours=9)
    check_out_by = check_out + timedelta(hours=3)

    response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "hotel",
            "location_name": "Atocha Stay",
            "start_at": check_in.isoformat(),
            "end_at": check_out.isoformat(),
            "check_in_opens_at": check_in.isoformat(),
            "check_in_until_at": check_in_until.isoformat(),
            "check_out_by_at": check_out_by.isoformat(),
        },
        format="json",
    )

    assert response.status_code == 201
    items = response.json()["timeline_items"]
    assert items[0]["check_in_opens_at"] == check_in.isoformat().replace("+00:00", "Z")
    assert items[0]["check_in_until_at"] == check_in_until.isoformat().replace(
        "+00:00", "Z"
    )
    assert items[0]["check_out_by_at"] == check_out_by.isoformat().replace(
        "+00:00", "Z"
    )
    assert items[1]["check_out_by_at"] == check_out_by.isoformat().replace(
        "+00:00", "Z"
    )


@pytest.mark.django_db
def test_hotel_window_fallback_orders_items_without_gap_warnings():
    user = User.objects.create_user(username="stay-fallback", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Rome")
    client = auth_client(user)
    base = timezone.now().replace(minute=0, second=0, microsecond=0)

    first_event = TimelineItem.objects.create(
        trip=trip,
        type="event",
        title="Lunch",
        start_at=base + timedelta(hours=1),
    )
    plan = TimelinePlan.objects.create(
        trip=trip,
        type="hotel",
        location_name="Late Check-in Hotel",
        check_in_opens_at=base + timedelta(hours=2),
        check_in_until_at=base + timedelta(hours=11),
    )
    TimelineItem.objects.create(
        trip=trip,
        plan=plan,
        type="hotel",
        title="Check in at Late Check-in Hotel",
        occurrence_kind="check_in",
        sequence=0,
        location_name="Late Check-in Hotel",
    )
    second_event = TimelineItem.objects.create(
        trip=trip,
        type="event",
        title="Dinner",
        start_at=base + timedelta(hours=5),
    )

    response = client.get(f"/api/v1/trips/{trip.id}/timeline/")

    assert response.status_code == 200
    items = response.json()["items"]
    assert [item["id"] for item in items] == [
        str(first_event.id),
        str(plan.timeline_items.get(occurrence_kind="check_in").id),
        str(second_event.id),
    ]
    assert items[0]["gap_after"] is None
    assert items[1]["gap_after"] is None


@pytest.mark.django_db
def test_hotel_actual_times_override_window_fallback_for_sorting():
    user = User.objects.create_user(username="stay-anchor", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Barcelona")
    client = auth_client(user)
    base = timezone.now().replace(minute=0, second=0, microsecond=0)

    afternoon_event = TimelineItem.objects.create(
        trip=trip,
        type="activity",
        title="Museum",
        start_at=base + timedelta(hours=4),
    )
    create_response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "hotel",
            "location_name": "Late Stay",
            "start_at": (base + timedelta(hours=10, minutes=30)).isoformat(),
            "end_at": (base + timedelta(days=1, hours=9, minutes=30)).isoformat(),
            "check_in_opens_at": (base + timedelta(hours=3)).isoformat(),
            "check_in_until_at": (base + timedelta(hours=12)).isoformat(),
            "check_out_by_at": (base + timedelta(days=1, hours=12)).isoformat(),
        },
        format="json",
    )

    assert create_response.status_code == 201
    response = client.get(f"/api/v1/trips/{trip.id}/timeline/")

    assert response.status_code == 200
    items = response.json()["items"]
    assert items[0]["id"] == str(afternoon_event.id)
    assert items[1]["occurrence_kind"] == "check_in"
    assert items[1]["start_at"] == (
        base + timedelta(hours=10, minutes=30)
    ).isoformat().replace("+00:00", "Z")


@pytest.mark.django_db
def test_today_endpoint_includes_hotel_window_fallback_without_exact_time():
    user = User.objects.create_user(username="stay-today", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Lisbon", timezone="Europe/Lisbon")
    plan = TimelinePlan.objects.create(
        trip=trip,
        type="hotel",
        location_name="Lisbon Stay",
        check_in_opens_at=datetime(2026, 6, 16, 15, 0, tzinfo=dt_timezone.utc),
        check_in_until_at=datetime(2026, 6, 17, 0, 0, tzinfo=dt_timezone.utc),
    )
    TimelineItem.objects.create(
        trip=trip,
        plan=plan,
        type="hotel",
        title="Check in at Lisbon Stay",
        occurrence_kind="check_in",
        sequence=0,
        location_name="Lisbon Stay",
    )

    response = auth_client(user).get(
        "/api/v1/timeline-items/today/?date=2026-06-16&timezone=Europe/Lisbon"
    )

    assert response.status_code == 200
    assert len(response.json()["items"]) == 1
    assert response.json()["items"][0]["occurrence_kind"] == "check_in"


@pytest.mark.django_db
def test_hotel_check_in_can_be_pinned_after_arrival_across_surfaces():
    user = User.objects.create_user(username="stay-pin-after", password="Password123!")
    trip = Trip.objects.create(
        owner=user, title="Pinned Stay", timezone="Europe/Tirane"
    )
    client = auth_client(user)
    display_timezone = ZoneInfo(trip.timezone)
    base_local = (timezone.localtime(timezone.now(), display_timezone) + timedelta(days=1)).replace(
        hour=8, minute=0, second=0, microsecond=0
    )
    base = base_local.astimezone(dt_timezone.utc)

    flight_response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "flight",
            "status": "booked",
            "legs": [
                {
                    "sequence": 0,
                    "origin_name": "Tirana",
                    "destination_name": "Madrid",
                    "depart_at": base.isoformat(),
                    "arrive_at": (base + timedelta(hours=3)).isoformat(),
                }
            ],
        },
        format="json",
    )
    assert flight_response.status_code == 201
    arrival_id = flight_response.json()["timeline_items"][1]["id"]
    departure_id = flight_response.json()["timeline_items"][0]["id"]

    hotel_response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "hotel",
            "location_name": "Atocha Stay",
            "check_in_opens_at": (base - timedelta(hours=3)).isoformat(),
            "check_in_until_at": (base + timedelta(hours=8)).isoformat(),
            "placements": [
                {
                    "occurrence_kind": "check_in",
                    "sequence": 0,
                    "mode": "pin_after",
                    "anchor_item": arrival_id,
                },
                {
                    "occurrence_kind": "check_out",
                    "sequence": 1,
                    "mode": "auto",
                    "anchor_item": None,
                },
            ],
        },
        format="json",
    )

    assert hotel_response.status_code == 201
    check_in_id = hotel_response.json()["timeline_items"][0]["id"]

    timeline_response = client.get(f"/api/v1/trips/{trip.id}/timeline/")
    overview_response = client.get(f"/api/v1/trips/{trip.id}/overview/")
    today_response = client.get(
        f"/api/v1/timeline-items/today/?date={base_local.date().isoformat()}&timezone=Europe/Tirane"
    )

    assert timeline_response.status_code == 200
    assert overview_response.status_code == 200
    assert today_response.status_code == 200

    timeline_items = timeline_response.json()["items"]
    overview_items = overview_response.json()["items"]
    today_items = today_response.json()["items"]

    assert [item["id"] for item in timeline_items[:3]] == [
        departure_id,
        arrival_id,
        check_in_id,
    ]
    assert timeline_items[1]["gap_after"] is None
    assert [item["id"] for item in overview_items[:3]] == [
        departure_id,
        arrival_id,
        check_in_id,
    ]
    assert [item["id"] for item in today_items[:3]] == [
        departure_id,
        arrival_id,
        check_in_id,
    ]
    assert (
        overview_response.json()["summary"]["next_upcoming_item"]["id"] == departure_id
    )


@pytest.mark.django_db
def test_untimed_activity_can_be_pinned_after_arrival_across_surfaces():
    user = User.objects.create_user(
        username="activity-pin-after", password="Password123!"
    )
    trip = Trip.objects.create(
        owner=user, title="Pinned Activity", timezone="Europe/Tirane"
    )
    client = auth_client(user)
    display_timezone = ZoneInfo(trip.timezone)
    base_local = (
        timezone.localtime(timezone.now(), display_timezone) + timedelta(days=1)
    ).replace(hour=8, minute=0, second=0, microsecond=0)
    base = base_local.astimezone(dt_timezone.utc)

    flight_response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "flight",
            "status": "booked",
            "legs": [
                {
                    "sequence": 0,
                    "origin_name": "Tirana",
                    "destination_name": "Madrid",
                    "depart_at": base.isoformat(),
                    "arrive_at": (base + timedelta(hours=3)).isoformat(),
                }
            ],
        },
        format="json",
    )
    assert flight_response.status_code == 201
    departure_id = flight_response.json()["timeline_items"][0]["id"]
    arrival_id = flight_response.json()["timeline_items"][1]["id"]

    activity_response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "activity",
            "location_name": "Museum later",
            "placements": [
                {
                    "occurrence_kind": "event",
                    "sequence": 0,
                    "mode": "pin_after",
                    "anchor_item": arrival_id,
                }
            ],
        },
        format="json",
    )
    assert activity_response.status_code == 201
    activity_id = activity_response.json()["timeline_items"][0]["id"]

    timeline_response = client.get(f"/api/v1/trips/{trip.id}/timeline/")
    overview_response = client.get(f"/api/v1/trips/{trip.id}/overview/")
    today_response = client.get(
        f"/api/v1/timeline-items/today/?date={base_local.date().isoformat()}&timezone=Europe/Tirane"
    )

    assert timeline_response.status_code == 200
    assert overview_response.status_code == 200
    assert today_response.status_code == 200

    timeline_items = timeline_response.json()["items"]
    activity_item = next(item for item in timeline_items if item["id"] == activity_id)
    assert [item["id"] for item in timeline_items[:3]] == [
        departure_id,
        arrival_id,
        activity_id,
    ]
    assert [item["id"] for item in overview_response.json()["items"][:3]] == [
        departure_id,
        arrival_id,
        activity_id,
    ]
    assert [item["id"] for item in today_response.json()["items"][:3]] == [
        departure_id,
        arrival_id,
        activity_id,
    ]
    assert activity_item["placement_is_active"] is True
    assert activity_item["display_anchor_source"] == "placement"
    assert activity_item["display_anchor_at"] is not None


@pytest.mark.django_db
def test_exact_time_overrides_general_sticky_placement():
    user = User.objects.create_user(
        username="activity-exact-placement", password="Password123!"
    )
    trip = Trip.objects.create(owner=user, title="Exact Placement")
    client = auth_client(user)
    base = timezone.now().replace(minute=0, second=0, microsecond=0) + timedelta(days=1)

    anchor = TimelineItem.objects.create(
        trip=trip,
        type="event",
        title="Late anchor",
        start_at=base + timedelta(hours=6),
    )
    activity_response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "activity",
            "location_name": "Timed museum",
            "start_at": base.isoformat(),
            "placements": [
                {
                    "occurrence_kind": "event",
                    "sequence": 0,
                    "mode": "pin_after",
                    "anchor_item": str(anchor.id),
                }
            ],
        },
        format="json",
    )
    assert activity_response.status_code == 201
    activity_id = activity_response.json()["timeline_items"][0]["id"]

    timeline_response = client.get(f"/api/v1/trips/{trip.id}/timeline/")
    item_response = client.get(f"/api/v1/timeline-items/{activity_id}/")

    assert timeline_response.status_code == 200
    assert item_response.status_code == 200
    assert timeline_response.json()["items"][0]["id"] == activity_id
    assert item_response.json()["placement_is_active"] is False
    assert item_response.json()["display_anchor_source"] == "exact"


@pytest.mark.django_db
def test_hotel_check_out_can_be_pinned_before_departure():
    user = User.objects.create_user(username="stay-pin-before", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Pinned Checkout")
    client = auth_client(user)
    base = timezone.now().replace(minute=0, second=0, microsecond=0) + timedelta(days=1)

    departure_response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "train",
            "legs": [
                {
                    "sequence": 0,
                    "origin_name": "Madrid",
                    "destination_name": "Valencia",
                    "depart_at": (base + timedelta(hours=8)).isoformat(),
                    "arrive_at": (base + timedelta(hours=10)).isoformat(),
                }
            ],
        },
        format="json",
    )
    assert departure_response.status_code == 201
    departure_id = departure_response.json()["timeline_items"][0]["id"]

    hotel_response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "hotel",
            "location_name": "Central Stay",
            "check_in_opens_at": (base - timedelta(days=1)).isoformat(),
            "check_out_by_at": (base + timedelta(hours=12)).isoformat(),
            "placements": [
                {
                    "occurrence_kind": "check_in",
                    "sequence": 0,
                    "mode": "auto",
                    "anchor_item": None,
                },
                {
                    "occurrence_kind": "check_out",
                    "sequence": 1,
                    "mode": "pin_before",
                    "anchor_item": departure_id,
                },
            ],
        },
        format="json",
    )
    assert hotel_response.status_code == 201
    check_out_id = hotel_response.json()["timeline_items"][1]["id"]

    response = client.get(f"/api/v1/trips/{trip.id}/timeline/")

    assert response.status_code == 200
    ordered_ids = [item["id"] for item in response.json()["items"]]
    assert ordered_ids.index(check_out_id) < ordered_ids.index(departure_id)


@pytest.mark.django_db
def test_hotel_exact_time_ignores_sticky_placement():
    user = User.objects.create_user(
        username="stay-exact-placement", password="Password123!"
    )
    trip = Trip.objects.create(owner=user, title="Exact wins")
    client = auth_client(user)
    base = timezone.now().replace(minute=0, second=0, microsecond=0) + timedelta(days=2)

    later_event = TimelineItem.objects.create(
        trip=trip,
        type="event",
        title="Dinner",
        start_at=base + timedelta(hours=8),
    )

    response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "hotel",
            "location_name": "Late Stay",
            "start_at": (base + timedelta(hours=2)).isoformat(),
            "check_in_opens_at": base.isoformat(),
            "check_in_until_at": (base + timedelta(hours=10)).isoformat(),
            "placements": [
                {
                    "occurrence_kind": "check_in",
                    "sequence": 0,
                    "mode": "pin_after",
                    "anchor_item": str(later_event.id),
                },
                {
                    "occurrence_kind": "check_out",
                    "sequence": 1,
                    "mode": "auto",
                    "anchor_item": None,
                },
            ],
        },
        format="json",
    )

    assert response.status_code == 201
    check_in_id = response.json()["timeline_items"][0]["id"]

    timeline_response = client.get(f"/api/v1/trips/{trip.id}/timeline/")

    assert timeline_response.status_code == 200
    ordered_ids = [item["id"] for item in timeline_response.json()["items"]]
    assert ordered_ids.index(check_in_id) < ordered_ids.index(str(later_event.id))


@pytest.mark.django_db
def test_deleting_anchor_item_resets_hotel_placement_to_auto():
    user = User.objects.create_user(username="stay-reset", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Reset placement")
    client = auth_client(user)
    base = timezone.now().replace(minute=0, second=0, microsecond=0) + timedelta(
        hours=3
    )

    anchor = TimelineItem.objects.create(
        trip=trip,
        type="event",
        title="Landing transfer",
        start_at=base,
    )
    hotel_response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "hotel",
            "location_name": "Pinned Stay",
            "check_in_opens_at": (base - timedelta(hours=5)).isoformat(),
            "placements": [
                {
                    "occurrence_kind": "check_in",
                    "sequence": 0,
                    "mode": "pin_after",
                    "anchor_item": str(anchor.id),
                },
                {
                    "occurrence_kind": "check_out",
                    "sequence": 1,
                    "mode": "auto",
                    "anchor_item": None,
                },
            ],
        },
        format="json",
    )
    assert hotel_response.status_code == 201
    plan_id = hotel_response.json()["id"]
    check_in_id = hotel_response.json()["timeline_items"][0]["id"]

    delete_response = client.delete(f"/api/v1/timeline-items/{anchor.id}/")
    assert delete_response.status_code == 204

    plan_response = client.get(f"/api/v1/timeline-plans/{plan_id}/")
    item_response = client.get(f"/api/v1/timeline-items/{check_in_id}/")

    assert plan_response.status_code == 200
    assert item_response.status_code == 200
    assert plan_response.json()["placements"][0]["mode"] == "auto"
    assert plan_response.json()["placements"][0]["anchor_item"] is None
    assert item_response.json()["placement_mode"] == "auto"
    assert item_response.json()["placement_anchor_item"] is None
    assert item_response.json()["placement_note"] is None


@pytest.mark.django_db
def test_sticky_placement_validation_rejects_invalid_anchors():
    user = User.objects.create_user(
        username="stay-placement-validation", password="Password123!"
    )
    other_user = User.objects.create_user(
        username="stay-placement-other", password="Password123!"
    )
    trip = Trip.objects.create(owner=user, title="Validation")
    other_trip = Trip.objects.create(owner=other_user, title="Other")
    client = auth_client(user)
    same_plan_response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "hotel",
            "location_name": "Validation Stay",
        },
        format="json",
    )
    assert same_plan_response.status_code == 201
    plan_id = same_plan_response.json()["id"]
    own_check_out_id = same_plan_response.json()["timeline_items"][1]["id"]
    foreign_anchor = TimelineItem.objects.create(
        trip=other_trip,
        type="event",
        title="Foreign",
    )

    same_plan_patch = client.patch(
        f"/api/v1/timeline-plans/{plan_id}/",
        {
            "placements": [
                {
                    "occurrence_kind": "check_in",
                    "sequence": 0,
                    "mode": "pin_after",
                    "anchor_item": own_check_out_id,
                }
            ]
        },
        format="json",
    )
    foreign_trip_patch = client.patch(
        f"/api/v1/timeline-plans/{plan_id}/",
        {
            "placements": [
                {
                    "occurrence_kind": "check_in",
                    "sequence": 0,
                    "mode": "pin_after",
                    "anchor_item": str(foreign_anchor.id),
                }
            ]
        },
        format="json",
    )

    assert same_plan_patch.status_code == 400
    assert foreign_trip_patch.status_code == 400


@pytest.mark.django_db
def test_hotel_check_out_can_pin_after_its_own_check_in():
    user = User.objects.create_user(username="stay-own-anchor", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Own Anchor")
    client = auth_client(user)

    response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "hotel",
            "location_name": "Pinned Stay",
            "placements": [
                {
                    "occurrence_kind": "check_in",
                    "sequence": 0,
                    "mode": "auto",
                    "anchor_item": None,
                },
                {
                    "occurrence_kind": "check_out",
                    "sequence": 1,
                    "mode": "auto",
                    "anchor_item": None,
                },
            ],
        },
        format="json",
    )
    assert response.status_code == 201

    plan_id = response.json()["id"]
    check_in_id = response.json()["timeline_items"][0]["id"]

    patch_response = client.patch(
        f"/api/v1/timeline-plans/{plan_id}/",
        {
            "placements": [
                {
                    "occurrence_kind": "check_in",
                    "sequence": 0,
                    "mode": "auto",
                    "anchor_item": "",
                },
                {
                    "occurrence_kind": "check_out",
                    "sequence": 1,
                    "mode": "pin_after",
                    "anchor_item": check_in_id,
                },
            ]
        },
        format="json",
    )

    assert patch_response.status_code == 200
    placement = next(
        entry
        for entry in patch_response.json()["placements"]
        if entry["occurrence_kind"] == "check_out"
    )
    assert placement["mode"] == "pin_after"
    assert placement["anchor_item"] == check_in_id


@pytest.mark.django_db
def test_hotel_occurrence_statuses_survive_plan_updates():
    user = User.objects.create_user(username="stay-statuses", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Status Trip")
    client = auth_client(user)

    create_response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "hotel",
            "location_name": "Central Stay",
        },
        format="json",
    )

    assert create_response.status_code == 201
    plan_id = create_response.json()["id"]
    check_in_id = create_response.json()["timeline_items"][0]["id"]
    check_out_id = create_response.json()["timeline_items"][1]["id"]

    check_in_patch = client.patch(
        f"/api/v1/timeline-items/{check_in_id}/",
        {"status": "completed"},
        format="json",
    )
    check_out_patch = client.patch(
        f"/api/v1/timeline-items/{check_out_id}/",
        {"status": "booked"},
        format="json",
    )

    assert check_in_patch.status_code == 200
    assert check_out_patch.status_code == 200

    plan_patch = client.patch(
        f"/api/v1/timeline-plans/{plan_id}/",
        {
            "check_in_opens_at": timezone.now().replace(
                minute=0, second=0, microsecond=0
            ).isoformat(),
            "check_out_by_at": (
                timezone.now().replace(minute=0, second=0, microsecond=0)
                + timedelta(days=1)
            ).isoformat(),
        },
        format="json",
    )

    assert plan_patch.status_code == 200
    statuses = {
        item["occurrence_kind"]: item["status"]
        for item in plan_patch.json()["timeline_items"]
    }
    assert statuses["check_in"] == "completed"
    assert statuses["check_out"] == "booked"


@pytest.mark.django_db
def test_completing_hotel_check_out_completes_check_in_and_survives_plan_sync():
    user = User.objects.create_user(username="checkout-status", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Hotel Status Trip")
    client = auth_client(user)

    create_response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "hotel",
            "location_name": "Central Stay",
            "status": "booked",
        },
        format="json",
    )

    assert create_response.status_code == 201
    plan_id = create_response.json()["id"]
    check_in_id = create_response.json()["timeline_items"][0]["id"]
    check_out_id = create_response.json()["timeline_items"][1]["id"]

    check_out_patch = client.patch(
        f"/api/v1/timeline-items/{check_out_id}/",
        {"status": "completed"},
        format="json",
    )

    assert check_out_patch.status_code == 200
    assert TimelineItem.objects.get(id=check_in_id).status == "completed"
    assert TimelineItem.objects.get(id=check_out_id).status == "completed"

    plan_patch = client.patch(
        f"/api/v1/timeline-plans/{plan_id}/",
        {"reference_code": "STAY-42"},
        format="json",
    )

    assert plan_patch.status_code == 200
    statuses = {
        item["occurrence_kind"]: item["status"]
        for item in plan_patch.json()["timeline_items"]
    }
    assert statuses["check_in"] == "completed"
    assert statuses["check_out"] == "completed"


@pytest.mark.django_db
def test_plan_ticket_link_is_available_from_timeline_occurrence():
    user = User.objects.create_user(username="ticket", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Tickets")
    client = auth_client(user)

    create_response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "train",
            "legs": [
                {
                    "sequence": 0,
                    "origin_name": "Valencia",
                    "destination_name": "Madrid",
                }
            ],
        },
        format="json",
    )
    plan_id = create_response.json()["id"]
    link_response = client.post(
        f"/api/v1/timeline-plans/{plan_id}/links/",
        {
            "label": "Renfe ticket",
            "url": "https://example.com/ticket",
            "link_type": "ticket",
        },
        format="json",
    )
    timeline_response = client.get(f"/api/v1/trips/{trip.id}/timeline/")

    assert link_response.status_code == 201
    assert timeline_response.status_code == 200
    assert (
        timeline_response.json()["items"][0]["primary_ticket_url"]
        == "https://example.com/ticket"
    )


@pytest.mark.django_db
def test_owner_can_delete_timeline_plan_and_generated_occurrences():
    user = User.objects.create_user(username="delete-plan", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Delete")
    client = auth_client(user)

    create_response = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "flight",
            "legs": [
                {
                    "sequence": 0,
                    "origin_name": "Tirana",
                    "destination_name": "Madrid",
                }
            ],
        },
        format="json",
    )
    plan_id = create_response.json()["id"]

    response = client.delete(f"/api/v1/timeline-plans/{plan_id}/")

    assert response.status_code == 204
    assert TimelinePlan.objects.filter(id=plan_id).count() == 0
    assert TimelineItem.objects.filter(plan_id=plan_id).count() == 0


@pytest.mark.django_db
def test_plan_level_link_can_be_deleted_from_detail_endpoint():
    user = User.objects.create_user(
        username="delete-plan-link", password="Password123!"
    )
    trip = Trip.objects.create(owner=user, title="Links")
    plan = TimelinePlan.objects.create(trip=trip, type="event", title_override="Museum")
    link = plan.links.create(
        label="Ticket",
        url="https://example.com/ticket",
        link_type="ticket",
    )

    response = auth_client(user).delete(f"/api/v1/links/{link.id}/")

    assert response.status_code == 204
    assert plan.links.count() == 0


@pytest.mark.django_db
def test_reader_cannot_mutate_timeline_plan():
    owner = User.objects.create_user(username="plan-owner", password="Password123!")
    reader = User.objects.create_user(username="plan-reader", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Shared")
    plan = TimelinePlan.objects.create(trip=trip, type="event", title_override="Museum")
    TripMembership.objects.create(
        trip=trip,
        user=reader,
        role=TripMembership.Role.READER,
        invited_by=owner,
    )

    response = auth_client(reader).patch(
        f"/api/v1/timeline-plans/{plan.id}/",
        {"title_override": "Changed"},
        format="json",
    )

    assert response.status_code == 403


@pytest.mark.django_db
def test_google_maps_at_url_coordinates_are_extracted_for_timeline_item():
    user = User.objects.create_user(username="google-at", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Maps")

    response = auth_client(user).post(
        f"/api/v1/trips/{trip.id}/timeline/",
        {
            "title": "Museum",
            "type": "event",
            "maps_url": "https://www.google.com/maps/place/Museum/@41.4033800,2.1740300,17z/",
        },
        format="json",
    )

    assert response.status_code == 201
    body = response.json()
    assert body["latitude"] == "41.4033800"
    assert body["longitude"] == "2.1740300"


@pytest.mark.django_db
def test_google_maps_query_coordinates_are_extracted_for_timeline_item():
    user = User.objects.create_user(username="google-query", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Maps")

    response = auth_client(user).post(
        f"/api/v1/trips/{trip.id}/timeline/",
        {
            "title": "Park",
            "type": "activity",
            "maps_url": "https://www.google.com/maps/search/?api=1&query=48.8583700,2.2944810",
        },
        format="json",
    )

    assert response.status_code == 201
    body = response.json()
    assert body["latitude"] == "48.8583700"
    assert body["longitude"] == "2.2944810"


@pytest.mark.django_db
def test_apple_maps_coordinates_are_extracted_for_timeline_plan():
    user = User.objects.create_user(username="apple-maps", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Maps")

    response = auth_client(user).post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "event",
            "title_override": "Coffee",
            "maps_url": "https://maps.apple.com/?ll=37.3318200,-122.0311800&q=Apple%20Park",
        },
        format="json",
    )

    assert response.status_code == 201
    body = response.json()
    assert body["latitude"] == "37.3318200"
    assert body["longitude"] == "-122.0311800"


@pytest.mark.django_db
def test_openstreetmap_coordinates_are_extracted_for_timeline_plan():
    user = User.objects.create_user(username="osm-maps", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Maps")

    response = auth_client(user).post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "event",
            "title_override": "Square",
            "maps_url": "https://www.openstreetmap.org/?mlat=51.5007000&mlon=-0.1246000#map=18/51.5007000/-0.1246000",
        },
        format="json",
    )

    assert response.status_code == 201
    body = response.json()
    assert body["latitude"] == "51.5007000"
    assert body["longitude"] == "-0.1246000"


@pytest.mark.django_db
def test_invalid_maps_url_leaves_coordinates_null():
    user = User.objects.create_user(username="invalid-maps", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Maps")

    response = auth_client(user).post(
        f"/api/v1/trips/{trip.id}/timeline/",
        {
            "title": "Somewhere",
            "type": "event",
            "maps_url": "https://www.google.com/maps/place/Somewhere",
        },
        format="json",
    )

    assert response.status_code == 201
    body = response.json()
    assert body["latitude"] is None
    assert body["longitude"] is None


@pytest.mark.django_db
def test_explicit_coordinates_are_not_overwritten_by_maps_url():
    user = User.objects.create_user(username="explicit-maps", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Maps")
    item = TimelineItem.objects.create(
        trip=trip,
        type="event",
        title="Pinned place",
        latitude="10.0000000",
        longitude="20.0000000",
    )

    response = auth_client(user).patch(
        f"/api/v1/timeline-items/{item.id}/",
        {
            "maps_url": "https://www.google.com/maps/search/?api=1&query=48.8583700,2.2944810",
            "latitude": "10.0000000",
            "longitude": "20.0000000",
        },
        format="json",
    )

    assert response.status_code == 200
    body = response.json()
    assert body["latitude"] == "10.0000000"
    assert body["longitude"] == "20.0000000"


@pytest.mark.django_db
def test_transfer_item_generates_directions_url_from_known_places():
    user = User.objects.create_user(
        username="transfer-directions", password="Password123!"
    )
    trip = Trip.objects.create(owner=user, title="Known Places")
    origin = TimelineItem.objects.create(
        trip=trip,
        type="hotel",
        title="Hotel",
        location_name="Central Hotel",
        latitude="41.4033800",
        longitude="2.1740300",
    )
    destination = TimelineItem.objects.create(
        trip=trip,
        type="event",
        title="Museum",
        location_name="City Museum",
        latitude="41.3917000",
        longitude="2.1649000",
    )

    response = auth_client(user).post(
        f"/api/v1/trips/{trip.id}/timeline/",
        {
            "title": "Transfer",
            "type": "transport",
            "origin_item": str(origin.id),
            "destination_item": str(destination.id),
        },
        format="json",
    )

    assert response.status_code == 201
    body = response.json()
    assert body["origin_name"] == "Central Hotel"
    assert body["destination_name"] == "City Museum"
    assert body["origin_item"] == str(origin.id)
    assert body["destination_item"] == str(destination.id)
    assert body["maps_url"] == (
        "https://www.google.com/maps/dir/?api=1"
        "&origin=41.4033800,2.1740300"
        "&destination=41.3917000,2.1649000"
    )


@pytest.mark.django_db
def test_transfer_item_rejects_known_place_from_another_trip():
    user = User.objects.create_user(
        username="transfer-cross-trip", password="Password123!"
    )
    trip = Trip.objects.create(owner=user, title="Trip One")
    other_trip = Trip.objects.create(owner=user, title="Trip Two")
    origin = TimelineItem.objects.create(
        trip=other_trip,
        type="hotel",
        title="Other Hotel",
        location_name="Other Hotel",
        latitude="41.4033800",
        longitude="2.1740300",
    )

    response = auth_client(user).post(
        f"/api/v1/trips/{trip.id}/timeline/",
        {
            "title": "Transfer",
            "type": "transport",
            "origin_item": str(origin.id),
            "destination_name": "Station",
        },
        format="json",
    )

    assert response.status_code == 400
    assert "origin_item" in response.json()["errors"]


@pytest.mark.django_db
def test_transfer_plan_generates_occurrence_directions_url_from_known_places():
    user = User.objects.create_user(username="plan-directions", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Known Places")
    origin = TimelineItem.objects.create(
        trip=trip,
        type="hotel",
        title="Hotel",
        location_name="Central Hotel",
        latitude="41.4033800",
        longitude="2.1740300",
    )
    destination = TimelineItem.objects.create(
        trip=trip,
        type="event",
        title="Museum",
        location_name="City Museum",
        latitude="41.3917000",
        longitude="2.1649000",
    )

    response = auth_client(user).post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "transport",
            "title_override": "Metro to museum",
            "origin_item": str(origin.id),
            "destination_item": str(destination.id),
        },
        format="json",
    )

    assert response.status_code == 201
    body = response.json()
    occurrence = body["timeline_items"][0]
    assert body["maps_url"] == (
        "https://www.google.com/maps/dir/?api=1"
        "&origin=41.4033800,2.1740300"
        "&destination=41.3917000,2.1649000"
    )
    assert occurrence["origin_name"] == "Central Hotel"
    assert occurrence["destination_name"] == "City Museum"
    assert occurrence["maps_url"] == body["maps_url"]
    assert occurrence["origin_item"] == str(origin.id)
    assert occurrence["destination_item"] == str(destination.id)


@pytest.mark.django_db
def test_transfer_plan_preserves_manual_maps_url_with_known_places():
    user = User.objects.create_user(
        username="manual-directions", password="Password123!"
    )
    trip = Trip.objects.create(owner=user, title="Known Places")
    origin = TimelineItem.objects.create(
        trip=trip,
        type="hotel",
        title="Hotel",
        location_name="Central Hotel",
        latitude="41.4033800",
        longitude="2.1740300",
    )
    destination = TimelineItem.objects.create(
        trip=trip,
        type="event",
        title="Museum",
        location_name="City Museum",
        latitude="41.3917000",
        longitude="2.1649000",
    )
    manual_url = "https://example.com/custom-directions"

    response = auth_client(user).post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "transport",
            "origin_item": str(origin.id),
            "destination_item": str(destination.id),
            "maps_url": manual_url,
        },
        format="json",
    )

    assert response.status_code == 201
    body = response.json()
    assert body["maps_url"] == manual_url
    assert body["timeline_items"][0]["maps_url"] == manual_url


@pytest.mark.django_db
def test_adding_a_return_leg_accepts_placements_for_the_new_occurrences():
    """Adding a second leg to a saved flight must not reject its placements.

    The plan arrives from the viewset with `timeline_items` prefetched. Adding
    a leg regenerates the occurrences, but `sync_plan_occurrences` works on its
    own re-fetched copy, so the instance the serializer still holds keeps the
    prefetch cache it was loaded with. Placement validation read that cache and
    could not see the return leg's occurrences, rejecting a payload describing
    the plan the request had just created.
    """
    user = User.objects.create_user(username="return-leg", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Spain")
    client = auth_client(user)
    base = timezone.now().replace(minute=0, second=0, microsecond=0)

    outbound = client.post(
        f"/api/v1/trips/{trip.id}/plans/",
        {
            "type": "flight",
            "status": "booked",
            "legs": [
                {
                    "sequence": 0,
                    "origin_name": "Tirana",
                    "destination_name": "Madrid",
                    "depart_at": (base + timedelta(hours=2)).isoformat(),
                    "arrive_at": (base + timedelta(hours=5)).isoformat(),
                }
            ],
        },
        format="json",
    )
    assert outbound.status_code == 201
    plan_id = outbound.json()["id"]

    response = client.patch(
        f"/api/v1/timeline-plans/{plan_id}/",
        {
            "legs": [
                {
                    "sequence": 0,
                    "origin_name": "Tirana",
                    "destination_name": "Madrid",
                    "depart_at": (base + timedelta(hours=2)).isoformat(),
                    "arrive_at": (base + timedelta(hours=5)).isoformat(),
                },
                {
                    "sequence": 1,
                    "origin_name": "Madrid",
                    "destination_name": "Tirana",
                    "depart_at": (base + timedelta(days=4, hours=8)).isoformat(),
                    "arrive_at": (base + timedelta(days=4, hours=11)).isoformat(),
                },
            ],
            "placements": [
                {"occurrence_kind": "departure", "sequence": 0, "mode": "auto", "anchor_item": None},
                {"occurrence_kind": "arrival", "sequence": 1, "mode": "auto", "anchor_item": None},
                {"occurrence_kind": "departure", "sequence": 2, "mode": "auto", "anchor_item": None},
                {"occurrence_kind": "arrival", "sequence": 3, "mode": "auto", "anchor_item": None},
            ],
        },
        format="json",
    )

    assert response.status_code == 200, response.json()
    body = response.json()
    assert len(body["legs"]) == 2
    assert TimelineItem.objects.filter(plan_id=plan_id).count() == 4

    # DRF resets the prefetch cache after save, so the response was never the
    # symptom here; asserted anyway to pin the end state both legs should reach.
    assert [item["occurrence_kind"] for item in body["timeline_items"]] == [
        "departure",
        "arrival",
        "departure",
        "arrival",
    ]
    assert len(body["placements"]) == 4


def _transfer_plan(trip, **kwargs):
    """A transport plan and the transfer occurrence it materialises."""
    plan = TimelinePlan.objects.create(trip=trip, type="transport", **kwargs)
    return plan, TimelineItem.objects.create(
        trip=trip,
        plan=plan,
        type="transport",
        occurrence_kind=TimelineItem.OccurrenceKind.TRANSFER,
        title="",
        **kwargs,
    )


@pytest.mark.django_db
def test_transfer_title_names_the_kind_of_place_not_the_city():
    """The reported bug: two places in one city both label as that city."""
    user = User.objects.create_user(username="koln", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Köln")
    airport = Place.objects.create(
        owner=user, name="Köln Bonn Airport", locality_name="Köln",
        provider="google", provider_types=["airport", "point_of_interest"],
    )
    hotel = Place.objects.create(
        owner=user, name="Hotel Mondial", locality_name="Köln",
        provider="google", provider_types=["lodging", "point_of_interest"],
    )
    _, item = _transfer_plan(
        trip, origin_place=airport, destination_place=hotel,
        origin_name="Köln", destination_name="Köln",
    )

    assert item.generated_title == "Transfer from the airport to the hotel"
    assert item.plan.generated_title == "Transfer from the airport to the hotel"


@pytest.mark.django_db
def test_transfer_title_prefers_the_category_saved_for_this_trip():
    user = User.objects.create_user(username="curated", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Curated")
    # Google calls it a transit station; the traveller filed it as a station.
    station = Place.objects.create(
        owner=user, name="Hauptbahnhof", provider_types=["point_of_interest"],
    )
    venue = Place.objects.create(owner=user, name="Lanxess Arena", provider_types=[])
    TripPlace.objects.create(trip=trip, place=station, category="station")
    TripPlace.objects.create(trip=trip, place=venue, category="venue")
    _, item = _transfer_plan(trip, origin_place=station, destination_place=venue)

    assert item.generated_title == "Transfer from the station to the venue"


@pytest.mark.django_db
def test_transfer_title_falls_back_to_the_items_it_connects():
    user = User.objects.create_user(username="linked", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Linked")
    flight = TimelineItem.objects.create(trip=trip, type="flight", title="Flight")
    stay = TimelineItem.objects.create(trip=trip, type="hotel", title="Stay")
    _, item = _transfer_plan(trip, origin_item=flight, destination_item=stay)

    assert item.generated_title == "Transfer from the airport to the hotel"


@pytest.mark.django_db
def test_transfer_title_says_nothing_it_cannot_stand_behind():
    user = User.objects.create_user(username="vague", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Vague")
    _, bare = _transfer_plan(trip, origin_name="Köln", destination_name="Köln")
    # Two ends of the same kind name nothing between them.
    airport = Place.objects.create(owner=user, name="A", provider_types=["airport"])
    other = Place.objects.create(owner=user, name="B", provider_types=["airport"])
    _, same = _transfer_plan(trip, origin_place=airport, destination_place=other)
    # One end known is still worth saying.
    _, half = _transfer_plan(trip, destination_place=airport)

    assert bare.generated_title == "Transfer"
    assert same.generated_title == "Transfer"
    assert half.generated_title == "Transfer to the airport"


@pytest.mark.django_db
def test_a_title_override_still_wins_over_the_generated_one():
    user = User.objects.create_user(username="named", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Named")
    airport = Place.objects.create(owner=user, name="A", provider_types=["airport"])
    plan, item = _transfer_plan(trip, origin_place=airport)
    plan.title_override = "Taxi Ferran booked"
    plan.save()

    assert item.display_title == "Taxi Ferran booked"


@pytest.mark.django_db
def test_a_transfer_between_saved_places_gets_directions():
    """The regression's exact shape: places set, linked items never were.

    A form change in July stopped sending origin_item/destination_item, and the
    directions URL was only ever built from those, so the Map button vanished.
    """
    user = User.objects.create_user(username="places-only", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Places Only")
    airport = Place.objects.create(
        owner=user, name="Airport", latitude="50.8659000", longitude="7.1427000",
        provider_types=["airport"],
    )
    hotel = Place.objects.create(
        owner=user, name="Hotel", latitude="50.9375000", longitude="6.9603000",
        provider_types=["lodging"],
    )
    _, item = _transfer_plan(trip, origin_place=airport, destination_place=hotel)

    body = auth_client(user).get(f"/api/v1/timeline-items/{item.id}/").json()

    assert body["origin_item"] is None
    assert body["maps_url"] is None
    assert body["directions_url"] == (
        "https://www.google.com/maps/dir/?api=1"
        "&origin=50.8659000%2C7.1427000"
        "&destination=50.9375000%2C6.9603000"
    )


@pytest.mark.django_db
def test_directions_fall_back_to_names_when_a_place_has_no_coordinates():
    user = User.objects.create_user(username="no-coords", password="Password123!")
    trip = Trip.objects.create(owner=user, title="No Coordinates")
    hotel = Place.objects.create(
        owner=user, name="Pension Sülz", address="Sülzburgstraße 1, Köln",
    )
    _, item = _transfer_plan(
        trip, origin_place=hotel, destination_name="Köln Hauptbahnhof",
    )

    body = auth_client(user).get(f"/api/v1/timeline-items/{item.id}/").json()

    assert body["directions_url"] == (
        "https://www.google.com/maps/dir/?api=1"
        "&origin=S%C3%BClzburgstra%C3%9Fe+1%2C+K%C3%B6ln"
        "&destination=K%C3%B6ln+Hauptbahnhof"
    )


@pytest.mark.django_db
def test_directions_are_absent_when_an_end_is_unknown_or_the_item_is_not_a_transfer():
    user = User.objects.create_user(username="no-directions", password="Password123!")
    trip = Trip.objects.create(owner=user, title="No Directions")
    _, half = _transfer_plan(trip, origin_name="Köln")
    flight = TimelineItem.objects.create(
        trip=trip, type="flight", title="Flight",
        origin_name="Köln", destination_name="Madrid",
    )
    client = auth_client(user)

    assert client.get(f"/api/v1/timeline-items/{half.id}/").json()["directions_url"] is None
    # A flight has two endpoints too, but driving between airports is not what
    # it is asking of you.
    assert client.get(f"/api/v1/timeline-items/{flight.id}/").json()["directions_url"] is None


@pytest.mark.django_db
def test_reading_transfer_endpoints_does_not_scale_with_the_timeline():
    """Titles and directions read four relations per transfer.

    Read lazily that is several queries an item, invisible on the two transfers
    a test trip has and ruinous on a real itinerary. Counted against itself
    rather than a fixed number, and narrowed to the place tables, so an
    unrelated query elsewhere neither breaks this nor hides a regression here.
    """
    user = User.objects.create_user(username="query-count", password="Password123!")
    client = auth_client(user)

    def timeline_with(transfer_count):
        trip = Trip.objects.create(owner=user, title=f"Trip of {transfer_count}")
        for index in range(transfer_count):
            origin = Place.objects.create(
                owner=user, name=f"From {index}", provider_types=["airport"],
                latitude="50.8659000", longitude="7.1427000",
            )
            destination = Place.objects.create(
                owner=user, name=f"To {index}", provider_types=["lodging"],
                latitude="50.9375000", longitude="6.9603000",
            )
            TripPlace.objects.create(trip=trip, place=origin, category="airport")
            TripPlace.objects.create(trip=trip, place=destination, category="hotel")
            _transfer_plan(trip, origin_place=origin, destination_place=destination)
        return f"/api/v1/trips/{trip.id}/timeline/"

    small, large = timeline_with(1), timeline_with(6)

    def place_queries(url):
        with CaptureQueriesContext(connection) as captured:
            assert client.get(url).status_code == 200
        return [
            query["sql"] for query in captured
            if "trips_place" in query["sql"] or "trips_tripplace" in query["sql"]
        ]

    assert len(place_queries(large)) == len(place_queries(small))


@pytest.mark.django_db
def test_travel_plan_title_reads_its_route_from_its_legs():
    user = get_user_model().objects.create_user(username="leg-title", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Spain", timezone="Europe/Madrid")
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(user).access_token}")

    response = client.post(f"/api/v1/trips/{trip.id}/plans/", {
        "type": "flight",
        "legs": [
            {"sequence": 0, "origin_name": "Tirana", "destination_name": "Rome",
             "depart_at": "2026-10-31T08:00:00Z", "arrive_at": "2026-10-31T09:30:00Z"},
            {"sequence": 1, "origin_name": "Rome", "destination_name": "Valencia",
             "depart_at": "2026-10-31T11:00:00Z", "arrive_at": "2026-10-31T13:00:00Z"},
        ],
    }, format="json")

    assert response.status_code == 201, response.content
    assert response.json()["display_title"] == "Tirana to Valencia flight"
    departure_id = response.json()["timeline_items"][0]["id"]
    item = client.get(f"/api/v1/timeline-items/{departure_id}/").json()
    assert item["plan_title"] == "Tirana to Valencia flight"
