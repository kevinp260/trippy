import pytest
from django.contrib.auth import get_user_model
from django.core.management import CommandError, call_command
from rest_framework.test import APIClient

from apps.common.management.commands.seed_demo import DEMO_EMAIL
from apps.timeline.models import TimelinePlan
from apps.trips.models import Place, Trip

pytestmark = pytest.mark.django_db

PASSWORD = "seed-test-only-Pass1"
User = get_user_model()


@pytest.fixture(autouse=True)
def development(settings, monkeypatch):
    settings.DEBUG = True
    monkeypatch.setenv("DEMO_USER_PASSWORD", PASSWORD)


def test_refuses_outside_development(settings):
    settings.DEBUG = False
    with pytest.raises(CommandError):
        call_command("seed_demo")
    assert not User.objects.exists()


def test_needs_a_password(monkeypatch):
    monkeypatch.delenv("DEMO_USER_PASSWORD")
    with pytest.raises(CommandError):
        call_command("seed_demo")
    assert not User.objects.exists()


def test_running_twice_changes_nothing():
    call_command("seed_demo")
    before = set(TimelinePlan.objects.values_list("id", flat=True))
    call_command("seed_demo")
    assert set(TimelinePlan.objects.values_list("id", flat=True)) == before


def test_reset_only_touches_the_demo_user():
    other = User.objects.create_user("other@example.com", "other@example.com", "x")
    trip = Trip.objects.create(owner=other, title="Mine")
    place = Place.objects.create(owner=other, name="Mine")
    call_command("seed_demo")
    old = set(Trip.objects.filter(owner__email=DEMO_EMAIL).values_list("id", flat=True))
    call_command("seed_demo", reset=True)

    assert Trip.objects.filter(id=trip.id).exists()
    assert Place.objects.filter(id=place.id).exists()
    new = set(Trip.objects.filter(owner__email=DEMO_EMAIL).values_list("id", flat=True))
    assert len(new) == 2 and not new & old


def test_demo_user_can_sign_in_and_see_today():
    call_command("seed_demo")
    client = APIClient()
    login = client.post(
        "/api/v1/auth/login/",
        {"username": DEMO_EMAIL, "password": PASSWORD},
        format="json",
    )
    assert login.status_code == 200, login.content
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.json()['access']}")

    assert client.get("/api/v1/auth/me/").json()["legal"]["blocking"] is None
    for trip in Trip.objects.all():
        response = client.get(f"/api/v1/trips/{trip.id}/timeline/")
        assert response.status_code == 200
        assert response.json()["items"]
    today = client.get("/api/v1/timeline-items/today/?timezone=Europe/Lisbon")
    assert "Fado night" in today.content.decode()
