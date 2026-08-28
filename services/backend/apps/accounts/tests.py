import re
from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.core import mail
from django.test import override_settings
from django.conf import settings
from rest_framework.test import APIClient
from allauth.account.models import EmailAddress


User = get_user_model()


def test_jwt_lifetimes_match_browser_session_policy():
    assert settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"] == timedelta(minutes=15)
    assert settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"] == timedelta(days=30)


@pytest.mark.django_db
@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    FRONTEND_APP_URL="http://localhost:3000",
    REQUIRE_VERIFIED_EMAIL=True,
)
def test_register_verify_login_and_me_flow():
    client = APIClient()

    register_response = client.post(
        "/api/v1/auth/register/",
        {
            "username": "alice",
            "email": "alice@example.com",
            "password": "TriplinePass123!",
        },
        format="json",
    )

    assert register_response.status_code == 201
    assert User.objects.filter(username="alice").exists()
    user = User.objects.get(username="alice")
    assert EmailAddress.objects.filter(user=user, verified=False).exists()
    assert len(mail.outbox) == 1

    unverified_login_response = client.post(
        "/api/v1/auth/login/",
        {
            "login": "alice@example.com",
            "password": "TriplinePass123!",
        },
        format="json",
    )

    assert unverified_login_response.status_code == 403
    assert unverified_login_response.json()["code"] == "email_verification_required"

    match = re.search(r"/auth/verify-email/(?P<key>[-:\w]+)/?", mail.outbox[0].body)
    assert match is not None
    verify_response = client.get(f"/api/v1/auth/verify-email/{match.group('key')}/")

    assert verify_response.status_code == 302
    assert verify_response["Location"].endswith("/login?verified=success")
    assert EmailAddress.objects.get(user=user, primary=True).verified is True

    login_response = client.post(
        "/api/v1/auth/login/",
        {
            "login": "alice@example.com",
            "password": "TriplinePass123!",
        },
        format="json",
    )

    assert login_response.status_code == 200
    access = login_response.json()["access"]

    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    me_response = client.get("/api/v1/auth/me/")

    assert me_response.status_code == 200
    assert me_response.json()["username"] == "alice"
    assert me_response.json()["email_verified"] is True


@pytest.mark.django_db
@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    FRONTEND_APP_URL="http://localhost:3000",
    REQUIRE_VERIFIED_EMAIL=False,
)
def test_register_without_required_verification_auto_signs_in_and_later_prompts():
    client = APIClient()

    register_response = client.post(
        "/api/v1/auth/register/",
        {
            "username": "milo",
            "email": "milo@example.com",
            "password": "TriplinePass123!",
        },
        format="json",
    )

    assert register_response.status_code == 201
    assert register_response.json()["requires_verification"] is False
    assert "access" in register_response.json()
    assert len(mail.outbox) == 0

    access = register_response.json()["access"]
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    me_response = client.get("/api/v1/auth/me/")
    assert me_response.status_code == 200
    assert me_response.json()["email_verified"] is False

    with override_settings(REQUIRE_VERIFIED_EMAIL=True):
        blocked_me_response = client.get("/api/v1/auth/me/")
        assert blocked_me_response.status_code == 403
        assert blocked_me_response.json()["code"] == "email_verification_required"

        resend_response = client.post("/api/v1/auth/resend-verification/", {}, format="json")
        assert resend_response.status_code == 200
        assert len(mail.outbox) == 1

        login_response = APIClient().post(
            "/api/v1/auth/login/",
            {
                "login": "milo@example.com",
                "password": "TriplinePass123!",
            },
            format="json",
        )
        assert login_response.status_code == 403
        assert login_response.json()["code"] == "email_verification_required"


def _signed_in_client(username="profileuser", password="OriginalPass123"):
    user = User.objects.create_user(
        username=username, email=f"{username}@example.com", password=password
    )
    EmailAddress.objects.create(
        user=user, email=user.email, primary=True, verified=True
    )
    client = APIClient()
    response = client.post(
        "/api/v1/auth/login/", {"login": username, "password": password}, format="json"
    )
    assert response.status_code == 200, response.data
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
    return client, user


@pytest.mark.django_db
def test_me_patch_updates_name_and_username():
    client, user = _signed_in_client()

    response = client.patch(
        "/api/v1/auth/me/",
        {"first_name": "Kevin", "last_name": "P", "username": "renamed"},
        format="json",
    )

    assert response.status_code == 200, response.data
    assert response.data["first_name"] == "Kevin"
    assert response.data["username"] == "renamed"
    user.refresh_from_db()
    assert user.username == "renamed"


@pytest.mark.django_db
def test_me_patch_rejects_taken_username():
    User.objects.create_user(username="taken", email="taken@example.com", password="x")
    client, user = _signed_in_client()

    response = client.patch("/api/v1/auth/me/", {"username": "TAKEN"}, format="json")

    assert response.status_code == 400
    assert "username" in response.data["errors"]
    user.refresh_from_db()
    assert user.username == "profileuser"


@pytest.mark.django_db
def test_me_patch_ignores_email():
    client, user = _signed_in_client()

    response = client.patch(
        "/api/v1/auth/me/", {"email": "attacker@example.com"}, format="json"
    )

    assert response.status_code == 200
    user.refresh_from_db()
    assert user.email == "profileuser@example.com"


@pytest.mark.django_db
def test_password_change_rejects_wrong_current_password():
    client, user = _signed_in_client()

    response = client.post(
        "/api/v1/auth/password/",
        {"current_password": "WrongPass123", "new_password": "BrandNewPass456"},
        format="json",
    )

    assert response.status_code == 400
    assert "current_password" in response.data["errors"]
    user.refresh_from_db()
    assert user.check_password("OriginalPass123")


@pytest.mark.django_db
def test_password_change_sets_password_and_revokes_refresh_tokens():
    from rest_framework_simplejwt.token_blacklist.models import (
        BlacklistedToken,
        OutstandingToken,
    )

    client, user = _signed_in_client()
    assert OutstandingToken.objects.filter(user=user).exists()

    response = client.post(
        "/api/v1/auth/password/",
        {"current_password": "OriginalPass123", "new_password": "BrandNewPass456"},
        format="json",
    )

    assert response.status_code == 204, getattr(response, "data", response)
    user.refresh_from_db()
    assert user.check_password("BrandNewPass456")

    outstanding = OutstandingToken.objects.filter(user=user)
    assert outstanding.exists()
    for token in outstanding:
        assert BlacklistedToken.objects.filter(token=token).exists()
