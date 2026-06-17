from datetime import datetime, timedelta, timezone as dt_timezone

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.trips.models import Trip

from .models import TimelineItem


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
    trip = Trip.objects.create(owner=user, title="Madrid Sprint", timezone="Europe/Madrid")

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
