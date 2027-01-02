"""Building the archive a person takes with them.

Structured data and the files together, because portability that hands back
metadata about photos without the photos is not portability. It is built by the
worker rather than served from a request: a full archive is gigabytes on a paid
plan and nothing should hold a connection open for that.

What it must not contain is other people's accounts. Collaborators appear by
the username and email their trip owner can already see, and nothing more.
"""

import json
import logging
import tempfile
import zipfile

from django.core.files import File
from django.core.serializers.json import DjangoJSONEncoder
from kvn_notify import export_user_data

from apps.attachments.models import MediaAsset, TimelineItemAttachment
from apps.notifications.models import ItemReminder
from apps.sharing.models import TripMembership
from apps.timeline.models import ChecklistItem, TimelineItem, TimelineItemLink, TimelinePlan
from apps.trips.models import Place, Trip, TripDestination, TripPlace


logger = logging.getLogger(__name__)


def _rows(queryset, fields):
    return [
        {field: getattr(row, field) for field in fields}
        for row in queryset
    ]


def build_document(user) -> dict:
    """Everything the account holds, as one JSON-serialisable structure."""
    owned_trips = Trip.objects.filter(owner=user)
    trip_ids = list(owned_trips.values_list("id", flat=True))

    return {
        "account": {
            "username": user.username,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "date_joined": user.date_joined,
        },
        "trips": _rows(
            owned_trips,
            ("id", "title", "description", "start_date", "end_date",
             "main_location", "timezone", "currency", "visibility", "cover_media_id",
             "created_at"),
        ),
        "places": _rows(
            Place.objects.filter(owner=user),
            ("id", "name", "address", "locality_name", "country_code",
             "latitude", "longitude", "provider", "timezone"),
        ),
        "trip_places": _rows(
            TripPlace.objects.filter(trip_id__in=trip_ids),
            ("id", "trip_id", "place_id", "label", "notes", "category"),
        ),
        "destinations": _rows(
            TripDestination.objects.filter(trip_id__in=trip_ids),
            ("id", "trip_id", "place_id", "label", "country_code", "latitude", "longitude"),
        ),
        "timeline_plans": _rows(
            TimelinePlan.objects.filter(trip_id__in=trip_ids),
            ("id", "trip_id", "type", "title_override", "description", "start_at",
             "end_at", "be_there_at", "location_name", "address", "maps_url",
             "provider_name", "reference_code", "cost_amount", "cost_currency",
             "payment_status", "status"),
        ),
        "timeline_items": _rows(
            TimelineItem.objects.filter(trip_id__in=trip_ids),
            ("id", "trip_id", "plan_id", "occurrence_kind", "type", "title",
             "title_override", "description", "start_at", "end_at", "be_there_at",
             "timezone", "location_name", "address", "maps_url", "status"),
        ),
        "links": _rows(
            TimelineItemLink.objects.filter(timeline_item__trip_id__in=trip_ids),
            ("id", "timeline_item_id", "label", "url", "link_type"),
        ),
        "checklist_items": _rows(
            ChecklistItem.objects.filter(timeline_item__trip_id__in=trip_ids),
            ("id", "timeline_item_id", "text", "is_done", "due_at"),
        ),
        # Both directions: trips this account shared out, and trips shared with
        # it. Collaborators appear only as the username and email their owner
        # can already see in the sharing panel.
        "collaborators": [
            {
                "trip_id": str(membership.trip_id),
                "username": membership.user.username,
                "email": membership.user.email,
                "role": membership.role,
            }
            for membership in TripMembership.objects.filter(
                trip_id__in=trip_ids
            ).select_related("user")
        ],
        "memberships": [
            {
                "trip_id": str(membership.trip_id),
                "trip_title": membership.trip.title,
                "role": membership.role,
            }
            for membership in TripMembership.objects.filter(user=user).select_related("trip")
        ],
        "media": _rows(
            MediaAsset.objects.filter(trip_id__in=trip_ids),
            ("id", "trip_id", "place_id", "title", "original_filename",
             "content_type", "media_type", "size_bytes", "captured_at", "compression"),
        ),
        "reminders": _rows(
            ItemReminder.objects.filter(user=user),
            ("id", "item_id", "send_at", "status", "sent_at", "error"),
        ),
        # Devices (without push keys), notifications sent in the last 90 days
        # and the reminders switch, as kvn-notify keeps them.
        "notifications": export_user_data(user),
    }


def _add_file(archive, field_file, arcname) -> None:
    """Copy one stored file into the archive, skipping what has gone missing.

    A file that is absent from storage must not fail the whole export; the
    person still wants everything else.
    """
    if not field_file:
        return
    try:
        with field_file.open("rb") as source:
            archive.writestr(arcname, source.read())
    except Exception:
        logger.warning("Export skipped unreadable file %s", getattr(field_file, "name", ""))


def build_archive(export) -> None:
    """Write the zip for this export and attach it to the row."""
    user = export.user
    trip_ids = list(Trip.objects.filter(owner=user).values_list("id", flat=True))

    with tempfile.NamedTemporaryFile(suffix=".zip") as handle:
        with zipfile.ZipFile(handle, "w", zipfile.ZIP_DEFLATED) as archive:
            archive.writestr(
                "account.json",
                json.dumps(build_document(user), cls=DjangoJSONEncoder, indent=2),
            )
            for media in MediaAsset.objects.filter(trip_id__in=trip_ids):
                _add_file(archive, media.file, f"media/{media.id}-{media.original_filename}")
            attachments = TimelineItemAttachment.objects.filter(
                timeline_item__trip_id__in=trip_ids
            ) | TimelineItemAttachment.objects.filter(plan__trip_id__in=trip_ids)
            for attachment in attachments.distinct():
                _add_file(
                    archive,
                    attachment.file,
                    f"documents/{attachment.id}-{attachment.original_filename}",
                )

        handle.flush()
        handle.seek(0)
        export.file.save(f"trippy-export-{export.id}.zip", File(handle), save=False)
        export.size_bytes = export.file.size
