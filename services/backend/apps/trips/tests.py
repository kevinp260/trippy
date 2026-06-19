from datetime import date, datetime, timedelta, timezone as dt_timezone

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.timeline.models import TimelineItem

from .models import Trip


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
