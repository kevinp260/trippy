"""A demo account for development, with a trip in progress and one coming up.

Dates are counted from today, so `--reset` is how the data is made current
again. Plans go through the same serializer as the API, which is what creates
their timeline occurrences and attaches their places to the trip.
"""

import os
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from allauth.account.models import EmailAddress
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.legal import record_acceptance
from apps.accounts.models import LegalAcceptance
from apps.timeline.models import ChecklistItem, TimelineItemLink
from apps.timeline.serializers import TimelinePlanSerializer
from apps.trips.models import Place, Trip, TripDestination

DEMO_EMAIL = "demo@example.com"

# name, address, city, country, latitude, longitude, category
PLACES = {
    "mad": ("Madrid-Barajas Airport", "Av de la Hispanidad", "Madrid", "ES", "40.4722", "-3.5609", "airport"),
    "lis": ("Lisbon Airport", "Alameda das Comunidades Portuguesas", "Lisbon", "PT", "38.7742", "-9.1342", "airport"),
    "baixa": ("Demo Hotel Baixa", "Rua Augusta", "Lisbon", "PT", "38.7110", "-9.1373", "hotel"),
    "belem": ("Belém Tower", "Av. Brasília", "Lisbon", "PT", "38.6916", "-9.2160", "activity"),
    "market": ("Time Out Market", "Av. 24 de Julho 49", "Lisbon", "PT", "38.7070", "-9.1459", "restaurant"),
    "alfama": ("Alfama", "Largo do Chafariz de Dentro", "Lisbon", "PT", "38.7112", "-9.1277", "venue"),
    "oceanario": ("Oceanário de Lisboa", "Esplanada Dom Carlos I", "Lisbon", "PT", "38.7635", "-9.0937", "activity"),
    "fco": ("Rome Fiumicino Airport", "Via dell'Aeroporto di Fiumicino", "Rome", "IT", "41.8003", "12.2389", "airport"),
    "trastevere": ("Demo Hotel Trastevere", "Viale di Trastevere", "Rome", "IT", "41.8867", "12.4722", "hotel"),
    "colosseum": ("Colosseum", "Piazza del Colosseo 1", "Rome", "IT", "41.8902", "12.4922", "activity"),
    "termini": ("Roma Termini", "Piazza dei Cinquecento", "Rome", "IT", "41.9009", "12.5020", "station"),
    "smn": ("Firenze Santa Maria Novella", "Piazza della Stazione", "Florence", "IT", "43.7765", "11.2480", "station"),
    "uffizi": ("Uffizi Gallery", "Piazzale degli Uffizi 6", "Florence", "IT", "43.7678", "11.2553", "activity"),
}


def place(key):
    name, address, city, country, latitude, longitude, category = PLACES[key]
    return {
        "category": category,
        "place_input": {
            "name": name,
            "address": address,
            "locality_name": city,
            "country_code": country,
            "latitude": latitude,
            "longitude": longitude,
        },
    }


class Command(BaseCommand):
    help = "Create a demo user with a current and an upcoming trip (development only)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Delete the demo user's own trips and places first, then "
            "recreate them with dates counted from today.",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("seed_demo only runs in development (DEBUG=true).")
        password = os.environ.get("DEMO_USER_PASSWORD")
        if not password:
            raise CommandError("Set DEMO_USER_PASSWORD in .env.dev first.")

        user = self.demo_user(password)
        if options["reset"]:
            Trip.objects.filter(owner=user).delete()
            Place.objects.filter(owner=user).delete()
        elif Trip.objects.filter(owner=user).exists():
            self.stdout.write(
                f"{DEMO_EMAIL} already has trips. Use --reset to recreate them."
            )
            return

        self.current_trip(user)
        self.upcoming_trip(user)
        self.stdout.write(self.style.SUCCESS(f"Seeded two trips for {DEMO_EMAIL}."))

    def demo_user(self, password):
        """The same account the sign-up form would leave behind, verified."""
        user, _ = get_user_model().objects.get_or_create(
            username=DEMO_EMAIL,
            defaults={"email": DEMO_EMAIL, "first_name": "Demo", "last_name": "Traveler"},
        )
        if not user.check_password(password):
            user.set_password(password)
            user.save()
        EmailAddress.objects.update_or_create(
            user=user, email=DEMO_EMAIL, defaults={"primary": True, "verified": True}
        )
        record_acceptance(
            user, settings.LEGAL_DOCUMENTS, LegalAcceptance.Source.REGISTRATION
        )
        return user

    def make_trip(self, user, zone, starts_in, days, destinations, **fields):
        """Returns the trip and `at(day, "HH:MM")`, a local time on trip day N."""
        tz = ZoneInfo(zone)
        start = timezone.localdate(timezone=tz) + timedelta(days=starts_in)
        trip = Trip.objects.create(
            owner=user,
            timezone=zone,
            currency="EUR",
            start_date=start,
            end_date=start + timedelta(days=days - 1),
            **fields,
        )
        for sequence, (label, country, latitude, longitude) in enumerate(destinations):
            TripDestination.objects.create(
                trip=trip,
                label=label,
                country_code=country,
                latitude=latitude,
                longitude=longitude,
                sequence=sequence,
            )

        def at(day, clock, zone=None):
            return datetime.combine(
                start + timedelta(days=day - 1),
                time.fromisoformat(clock),
                tzinfo=ZoneInfo(zone) if zone else tz,
            )

        return trip, at

    def plan(self, trip, type, **data):
        serializer = TimelinePlanSerializer(
            data={"type": type, "timezone": trip.timezone, **data},
            context={"trip": trip},
        )
        serializer.is_valid(raise_exception=True)
        return serializer.save(trip=trip)

    def current_trip(self, user):
        """Day 2 of 5 is today. Day 4 is empty on purpose."""
        trip, at = self.make_trip(
            user,
            "Europe/Lisbon",
            starts_in=-1,
            days=5,
            title="Lisbon getaway",
            main_location="Lisbon",
            description="Demo trip in progress.",
            destinations=[("Lisbon", "PT", "38.7223", "-9.1393")],
        )
        madrid = "Europe/Madrid"
        flight = self.plan(
            trip,
            "flight",
            provider_name="Demo Air",
            reference_code="DEMO42",
            status="booked",
            payment_status="paid",
            cost_amount="148.00",
            cost_currency="EUR",
            legs=[
                {
                    "origin_name": "Madrid",
                    "destination_name": "Lisbon",
                    "origin_ref": place("mad"),
                    "destination_ref": place("lis"),
                    "be_there_at": at(1, "08:00", madrid),
                    "depart_at": at(1, "10:00", madrid),
                    "arrive_at": at(1, "10:20"),
                },
                {
                    "origin_name": "Lisbon",
                    "destination_name": "Madrid",
                    "origin_ref": place("lis"),
                    "destination_ref": place("mad"),
                    "be_there_at": at(5, "16:30"),
                    "depart_at": at(5, "18:30"),
                    "arrive_at": at(5, "20:50", madrid),
                },
            ],
        )
        TimelineItemLink.objects.create(
            plan=flight,
            label="Manage booking",
            url="https://example.com/bookings/DEMO42",
            link_type=TimelineItemLink.LinkType.BOOKING,
        )
        self.plan(
            trip,
            "transport",
            title_override="Metro to the hotel",
            origin_name="Lisbon Airport",
            destination_name="Demo Hotel Baixa",
            start_at=at(1, "11:15"),
            end_at=at(1, "12:00"),
        )
        self.plan(
            trip,
            "hotel",
            location_ref=place("baixa"),
            provider_name="Demo Hotel Baixa",
            reference_code="BAIXA-1187",
            status="booked",
            payment_status="partial",
            cost_amount="420.00",
            cost_currency="EUR",
            start_at=at(1, "15:00"),
            end_at=at(5, "11:00"),
            check_in_opens_at=at(1, "15:00"),
            check_in_until_at=at(1, "22:00"),
            check_out_by_at=at(5, "11:00"),
        )
        tower = self.plan(
            trip,
            "activity",
            title_override="Belém Tower visit",
            location_ref=place("belem"),
            status="booked",
            payment_status="paid",
            reference_code="BELEM-203",
            start_at=at(2, "10:00"),
            end_at=at(2, "11:30"),
        )
        for order, (text, done) in enumerate(
            [("Download the tickets", True), ("Bring water", False), ("Charge the camera", False)]
        ):
            ChecklistItem.objects.create(
                timeline_item=tower.timeline_items.get(), text=text, is_done=done, order=order
            )
        self.plan(
            trip,
            "restaurant",
            location_ref=place("market"),
            start_at=at(2, "13:30"),
            end_at=at(2, "14:45"),
        )
        self.plan(
            trip,
            "event",
            title_override="Fado night",
            location_ref=place("alfama"),
            status="booked",
            payment_status="unpaid",
            cost_amount="35.00",
            cost_currency="EUR",
            start_at=at(2, "21:00"),
            end_at=at(2, "23:00"),
        )
        self.plan(
            trip,
            "activity",
            location_ref=place("oceanario"),
            start_at=at(3, "11:00"),
            end_at=at(3, "13:30"),
        )
        # No time and no place: what "still to sort" is for.
        self.plan(trip, "activity", title_override="Day trip to Sintra?")

    def upcoming_trip(self, user):
        """Three weeks out. The nights in Florence have no stay yet."""
        trip, at = self.make_trip(
            user,
            "Europe/Rome",
            starts_in=21,
            days=6,
            title="Rome and Florence",
            main_location="Rome",
            description="Demo trip still being planned.",
            destinations=[
                ("Rome", "IT", "41.9028", "12.4964"),
                ("Florence", "IT", "43.7696", "11.2558"),
            ],
        )
        self.plan(
            trip,
            "flight",
            provider_name="Demo Air",
            reference_code="DEMO77",
            status="booked",
            payment_status="paid",
            cost_amount="96.00",
            cost_currency="EUR",
            legs=[
                {
                    "origin_name": "Madrid",
                    "destination_name": "Rome",
                    "origin_ref": place("mad"),
                    "destination_ref": place("fco"),
                    "be_there_at": at(1, "07:30"),
                    "depart_at": at(1, "09:30"),
                    "arrive_at": at(1, "12:00"),
                }
            ],
        )
        self.plan(
            trip,
            "hotel",
            location_ref=place("trastevere"),
            reference_code="TRAST-552",
            status="booked",
            payment_status="unpaid",
            cost_amount="390.00",
            cost_currency="EUR",
            start_at=at(1, "15:00"),
            end_at=at(4, "10:00"),
        )
        self.plan(
            trip,
            "activity",
            title_override="Colosseum tour",
            location_ref=place("colosseum"),
            start_at=at(2, "09:30"),
            end_at=at(2, "12:00"),
        )
        self.plan(
            trip,
            "train",
            provider_name="Demo Rail",
            legs=[
                {
                    "origin_name": "Rome",
                    "destination_name": "Florence",
                    "origin_ref": place("termini"),
                    "destination_ref": place("smn"),
                    "depart_at": at(4, "11:35"),
                    "arrive_at": at(4, "13:10"),
                }
            ],
        )
        self.plan(
            trip,
            "activity",
            location_ref=place("uffizi"),
            start_at=at(5, "10:00"),
            end_at=at(5, "13:00"),
        )
