from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.attachments.models import TimelineItemAttachment
from apps.timeline.models import TimelineItem
from apps.trips.models import Trip

from .models import TripMembership, TripShareLink


User = get_user_model()


def auth_client(user):
    client = APIClient()
    token = RefreshToken.for_user(user)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
    return client


@pytest.mark.django_db
def test_reader_share_link_grants_read_only_access():
    owner = User.objects.create_user(username="owner", password="Password123!")
    reader = User.objects.create_user(username="reader", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Lisbon Escape")
    item = TimelineItem.objects.create(trip=trip, title="Flight", type="flight")
    attachment = TimelineItemAttachment.objects.create(
        timeline_item=item,
        file=SimpleUploadedFile("ticket.pdf", b"%PDF-1.4 fake", content_type="application/pdf"),
        original_filename="ticket.pdf",
        content_type="application/pdf",
        size_bytes=13,
        attachment_type="ticket",
    )

    owner_client = auth_client(owner)
    create_link_response = owner_client.post(
        f"/api/v1/trips/{trip.id}/share-links/",
        {"role": "reader"},
        format="json",
    )

    assert create_link_response.status_code == 201
    token = create_link_response.json()["token"]

    reader_client = auth_client(reader)
    join_response = reader_client.post(f"/api/v1/share/{token}/join/")

    assert join_response.status_code == 200
    assert join_response.json()["membership"]["role"] == "reader"

    list_response = reader_client.get("/api/v1/trips/")
    detail_response = reader_client.get(f"/api/v1/trips/{trip.id}/")
    patch_response = reader_client.patch(
        f"/api/v1/trips/{trip.id}/",
        {"title": "Changed"},
        format="json",
    )
    create_item_response = reader_client.post(
        f"/api/v1/trips/{trip.id}/timeline/",
        {"title": "Museum", "type": "event"},
        format="json",
    )
    download_response = reader_client.get(f"/api/v1/attachments/{attachment.id}/download/")

    assert list_response.status_code == 200
    assert any(result["id"] == str(trip.id) for result in list_response.json()["results"])
    assert detail_response.status_code == 200
    assert detail_response.json()["access_role"] == "reader"
    assert patch_response.status_code == 403
    assert create_item_response.status_code == 403
    assert download_response.status_code == 200


@pytest.mark.django_db
def test_editor_share_link_grants_edit_access():
    owner = User.objects.create_user(username="owner", password="Password123!")
    editor = User.objects.create_user(username="editor", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Japan Sprint")

    owner_client = auth_client(owner)
    create_link_response = owner_client.post(
        f"/api/v1/trips/{trip.id}/share-links/",
        {"role": "editor"},
        format="json",
    )
    token = create_link_response.json()["token"]

    editor_client = auth_client(editor)
    join_response = editor_client.post(f"/api/v1/share/{token}/join/")
    patch_response = editor_client.patch(
        f"/api/v1/trips/{trip.id}/",
        {"main_location": "Tokyo"},
        format="json",
    )
    create_item_response = editor_client.post(
        f"/api/v1/trips/{trip.id}/timeline/",
        {"title": "Hotel check-in", "type": "hotel"},
        format="json",
    )

    assert join_response.status_code == 200
    assert join_response.json()["membership"]["role"] == "editor"
    assert patch_response.status_code == 200
    assert patch_response.json()["main_location"] == "Tokyo"
    assert create_item_response.status_code == 201


@pytest.mark.django_db
def test_owner_can_change_role_and_remove_collaborator():
    owner = User.objects.create_user(username="owner", password="Password123!")
    guest = User.objects.create_user(username="guest", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Berlin Notes")
    membership = TripMembership.objects.create(
        trip=trip,
        user=guest,
        role=TripMembership.Role.EDITOR,
        invited_by=owner,
    )

    owner_client = auth_client(owner)
    guest_client = auth_client(guest)

    members_response = owner_client.get(f"/api/v1/trips/{trip.id}/members/")
    update_response = owner_client.patch(
        f"/api/v1/trips/{trip.id}/members/{membership.id}/",
        {"role": "reader"},
        format="json",
    )
    guest_patch_response = guest_client.patch(
        f"/api/v1/trips/{trip.id}/",
        {"title": "No longer editable"},
        format="json",
    )
    delete_response = owner_client.delete(f"/api/v1/trips/{trip.id}/members/{membership.id}/")
    guest_detail_response = guest_client.get(f"/api/v1/trips/{trip.id}/")

    assert members_response.status_code == 200
    assert members_response.json()["owner"]["username"] == "owner"
    assert update_response.status_code == 200
    assert update_response.json()["role"] == "reader"
    assert guest_patch_response.status_code == 403
    assert delete_response.status_code == 204
    assert guest_detail_response.status_code == 404


@pytest.mark.django_db
def test_expired_share_link_cannot_be_joined():
    owner = User.objects.create_user(username="owner", password="Password123!")
    guest = User.objects.create_user(username="guest", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Seville Weekend")
    share_link = TripShareLink.objects.create(
        trip=trip,
        created_by=owner,
        role=TripMembership.Role.READER,
        expires_at=timezone.now() - timedelta(minutes=5),
    )

    guest_client = auth_client(guest)
    join_response = guest_client.post(f"/api/v1/share/{share_link.token}/join/")

    assert join_response.status_code == 410
    share_link.refresh_from_db()
    assert share_link.is_active is False
