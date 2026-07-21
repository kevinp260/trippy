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
