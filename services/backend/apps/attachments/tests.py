import pytest
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.timeline.models import TimelineItem
from apps.trips.models import Trip

from .models import TimelineItemAttachment


User = get_user_model()


def auth_client(user):
    client = APIClient()
    token = RefreshToken.for_user(user)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.access_token}")
    return client


@pytest.mark.django_db
def test_attachment_upload_validation_blocks_invalid_files():
    user = User.objects.create_user(username="owner", password="Password123!")
    trip = Trip.objects.create(owner=user, title="Trip")
    item = TimelineItem.objects.create(trip=trip, title="Train", type="train")

    invalid_file = SimpleUploadedFile(
        "script.txt",
        b"echo nope",
        content_type="text/plain",
    )

    response = auth_client(user).post(
        f"/api/v1/timeline-items/{item.id}/attachments/",
        {
            "file": invalid_file,
            "attachment_type": "other",
        },
    )

    assert response.status_code == 400
    assert "file" in response.json()["errors"]
    assert TimelineItemAttachment.objects.count() == 0


@pytest.mark.django_db
def test_attachment_download_enforces_owner_permissions():
    owner = User.objects.create_user(username="owner", password="Password123!")
    outsider = User.objects.create_user(username="outsider", password="Password123!")
    trip = Trip.objects.create(owner=owner, title="Trip")
    item = TimelineItem.objects.create(trip=trip, title="Hotel", type="hotel")
    valid_file = SimpleUploadedFile(
        "ticket.pdf",
        b"%PDF-1.4 test pdf",
        content_type="application/pdf",
    )
    attachment = TimelineItemAttachment.objects.create(
        timeline_item=item,
        file=valid_file,
        original_filename="ticket.pdf",
        content_type="application/pdf",
        size_bytes=valid_file.size,
        attachment_type="ticket",
    )

    owner_response = auth_client(owner).get(
        f"/api/v1/attachments/{attachment.id}/download/"
    )
    outsider_response = auth_client(outsider).get(
        f"/api/v1/attachments/{attachment.id}/download/"
    )

    assert owner_response.status_code == 200
    assert outsider_response.status_code == 404
