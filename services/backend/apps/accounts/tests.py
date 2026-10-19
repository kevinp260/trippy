import re
import smtplib
from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from django.conf import settings
from rest_framework.test import APIClient
from allauth.account.models import EmailAddress
from allauth.socialaccount.models import SocialAccount


User = get_user_model()


@pytest.fixture(autouse=True)
def reset_throttles():
    """DRF keeps throttle history in the default cache, which outlives a test.

    Without this, whichever test happens to run first spends the budget and the
    next one sees a 429 instead of the behaviour it is asserting.
    """
    cache.clear()
    yield
    cache.clear()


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
            "accept_terms": True,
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
            "accept_terms": True,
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
def test_password_change_keeps_other_sessions_and_devices_by_default():
    from kvn_notify.models import PushSubscription as Device
    from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken

    client, user = _signed_in_client()
    Device.objects.create(user=user, endpoint="https://push.example/phone", p256dh="k", auth="a")

    response = client.post(
        "/api/v1/auth/password/",
        {"current_password": "OriginalPass123", "new_password": "BrandNewPass456"},
        format="json",
    )

    assert response.status_code == 204, getattr(response, "data", response)
    user.refresh_from_db()
    assert user.check_password("BrandNewPass456")
    assert not BlacklistedToken.objects.filter(token__user=user).exists()
    assert Device.objects.filter(user=user).exists()


@pytest.mark.django_db
def test_password_change_can_sign_out_everywhere_but_keeps_this_browser():
    from kvn_notify.models import PushSubscription as Device
    from rest_framework_simplejwt.token_blacklist.models import (
        BlacklistedToken,
        OutstandingToken,
    )

    client, user = _signed_in_client()
    here = Device.objects.create(user=user, endpoint="https://push.example/here", p256dh="k", auth="a")
    Device.objects.create(user=user, endpoint="https://push.example/lost-phone", p256dh="k", auth="a")
    assert OutstandingToken.objects.filter(user=user).exists()

    response = client.post(
        "/api/v1/auth/password/",
        {
            "current_password": "OriginalPass123",
            "new_password": "BrandNewPass456",
            "sign_out_everywhere": True,
            "keep_device": here.endpoint,
        },
        format="json",
    )

    assert response.status_code == 204, getattr(response, "data", response)
    for token in OutstandingToken.objects.filter(user=user):
        assert BlacklistedToken.objects.filter(token=token).exists()
    assert list(Device.objects.filter(user=user)) == [here]


def _laptop_client(user, issued_seconds_ago=60):
    """Another device, signed in a minute ago with a still-valid access token."""
    from rest_framework_simplejwt.tokens import AccessToken
    from django.utils import timezone

    token = AccessToken.for_user(user)
    token.set_iat(at_time=timezone.now() - timedelta(seconds=issued_seconds_ago))
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    return client


@pytest.mark.django_db
def test_signing_out_everywhere_ends_other_sessions_at_once_not_at_expiry():
    client, user = _signed_in_client()
    laptop = _laptop_client(user)
    assert laptop.get("/api/v1/auth/me/").status_code == 200

    response = client.post(
        "/api/v1/auth/password/",
        {
            "current_password": "OriginalPass123",
            "new_password": "BrandNewPass456",
            "sign_out_everywhere": True,
        },
        format="json",
    )
    assert response.status_code == 204

    # Its access token has minutes left, and is refused anyway.
    refused = laptop.get("/api/v1/auth/me/")
    assert refused.status_code == 401
    # kvn-notify's endpoints use the same login check.
    assert laptop.post("/api/v1/notify/test/", {}, format="json").status_code == 401

    # The browser that made the change signs straight back in and carries on.
    again = APIClient().post(
        "/api/v1/auth/login/", {"login": user.username, "password": "BrandNewPass456"}, format="json"
    )
    fresh = APIClient()
    fresh.credentials(HTTP_AUTHORIZATION=f"Bearer {again.data['access']}")
    assert fresh.get("/api/v1/auth/me/").status_code == 200


@pytest.mark.django_db
def test_a_plain_password_change_leaves_other_sessions_alone():
    client, user = _signed_in_client()
    laptop = _laptop_client(user)

    client.post(
        "/api/v1/auth/password/",
        {"current_password": "OriginalPass123", "new_password": "BrandNewPass456"},
        format="json",
    )

    assert laptop.get("/api/v1/auth/me/").status_code == 200


# --- Google sign-in -------------------------------------------------------
#
# The ID token is verified by allauth against Google's live certificates, so
# these patch the verification and assert what the view does with the claims.


def _google_claims(**overrides):
    claims = {
        "sub": "google-uid-1",
        "email": "traveler@example.com",
        "email_verified": True,
        "given_name": "Ada",
        "family_name": "Lovelace",
    }
    claims.update(overrides)
    return claims


@pytest.fixture
def google_identity(monkeypatch):
    """Patches token verification, returning a setter for the claims."""
    state = {"claims": _google_claims()}

    def fake_resolve(request, credential):
        if credential == "bad-token":
            raise ValueError("invalid token")
        return state["claims"]

    monkeypatch.setattr("apps.accounts.views.resolve_google_identity", fake_resolve)
    return state


@pytest.mark.django_db
def test_google_login_creates_a_verified_account(google_identity):
    client = APIClient()
    response = client.post(
        "/api/v1/auth/google/", {"credential": "good-token"}, format="json"
    )

    assert response.status_code == 200, response.data
    assert "access" in response.data and "refresh" in response.data

    user = User.objects.get(email="traveler@example.com")
    assert user.first_name == "Ada"
    assert user.last_name == "Lovelace"
    # Google is the credential, so there is no password to guess.
    assert not user.has_usable_password()

    address = EmailAddress.objects.get(user=user)
    assert address.verified is True

    # Verified from the start, so the mandatory-verification gate lets it past.
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")
    with override_settings(REQUIRE_VERIFIED_EMAIL=True):
        assert client.get("/api/v1/auth/me/").status_code == 200


@pytest.mark.django_db
def test_google_login_is_idempotent(google_identity):
    client = APIClient()
    first = client.post("/api/v1/auth/google/", {"credential": "t"}, format="json")
    second = client.post("/api/v1/auth/google/", {"credential": "t"}, format="json")

    assert first.status_code == 200 and second.status_code == 200
    assert User.objects.filter(email="traveler@example.com").count() == 1
    assert SocialAccount.objects.filter(provider="google").count() == 1


@pytest.mark.django_db
def test_google_login_links_an_existing_password_account(google_identity):
    existing = User.objects.create_user(
        username="traveler", email="Traveler@Example.com", password="ExistingPass123"
    )
    EmailAddress.objects.create(
        user=existing, email=existing.email, primary=True, verified=False
    )

    client = APIClient()
    response = client.post("/api/v1/auth/google/", {"credential": "t"}, format="json")

    assert response.status_code == 200, response.data
    assert User.objects.count() == 1
    assert SocialAccount.objects.get(provider="google").user_id == existing.pk
    # Google proved the address, so the pending verification is now settled.
    assert EmailAddress.objects.get(user=existing).verified is True

    # The original password still works: linking adds a way in, it does not
    # replace the one that was already there.
    login = client.post(
        "/api/v1/auth/login/",
        {"login": "traveler", "password": "ExistingPass123"},
        format="json",
    )
    assert login.status_code == 200, login.data


@pytest.mark.django_db
def test_google_login_refuses_an_unverified_google_address(google_identity):
    google_identity["claims"] = _google_claims(email_verified=False)

    response = APIClient().post(
        "/api/v1/auth/google/", {"credential": "t"}, format="json"
    )

    assert response.status_code == 400
    assert User.objects.count() == 0


@pytest.mark.django_db
def test_google_login_rejects_a_token_the_provider_refuses(google_identity):
    response = APIClient().post(
        "/api/v1/auth/google/", {"credential": "bad-token"}, format="json"
    )

    assert response.status_code == 400
    assert User.objects.count() == 0


# --- Google, the redirect flow --------------------------------------------
# Our own button sends people to Google and our callback brings back a code.
# Only the way the ID token is obtained differs, so these cover the exchange
# and the argument checks; everything past it is the same code the tests above
# already exercise.


class _FakeTokenResponse:
    def __init__(self, status_code, payload=None, text=""):
        self.status_code = status_code
        self._payload = payload or {}
        self.text = text

    def json(self):
        return self._payload


@pytest.fixture
def google_token_endpoint(monkeypatch, settings):
    """Stands in for oauth2.googleapis.com, recording what was sent to it."""
    settings.GOOGLE_OAUTH_CLIENT_ID = "client-id"
    settings.GOOGLE_OAUTH_CLIENT_SECRET = "client-secret"
    settings.GOOGLE_OAUTH_REDIRECT_URI = "http://testserver/api/auth/google/callback"
    state = {"sent": None, "response": _FakeTokenResponse(200, {"id_token": "good-token"})}

    def fake_post(url, data=None, timeout=None):
        state["sent"] = {"url": url, "data": data}
        return state["response"]

    monkeypatch.setattr("apps.accounts.services.requests.post", fake_post)
    return state


@pytest.mark.django_db
def test_google_code_signs_in_the_same_way_a_credential_does(
    google_identity, google_token_endpoint
):
    response = APIClient().post(
        "/api/v1/auth/google/",
        {"code": "auth-code", "code_verifier": "verifier"},
        format="json",
    )

    assert response.status_code == 200
    assert "access" in response.data
    assert User.objects.get().email == "traveler@example.com"

    # The verifier and the redirect_uri are what stop a stolen code being
    # redeemed by anyone else, so assert they actually leave the building.
    sent = google_token_endpoint["sent"]["data"]
    assert sent["code"] == "auth-code"
    assert sent["code_verifier"] == "verifier"
    assert sent["redirect_uri"] == "http://testserver/api/auth/google/callback"
    assert sent["grant_type"] == "authorization_code"


@pytest.mark.django_db
def test_google_code_reports_a_refused_exchange_without_leaking_why(
    google_identity, google_token_endpoint
):
    # What Google says here names our own misconfiguration.
    google_token_endpoint["response"] = _FakeTokenResponse(
        400, {}, text="redirect_uri_mismatch"
    )

    response = APIClient().post(
        "/api/v1/auth/google/",
        {"code": "auth-code", "code_verifier": "verifier"},
        format="json",
    )

    assert response.status_code == 400
    assert "redirect_uri_mismatch" not in str(response.data)
    assert User.objects.count() == 0


@pytest.mark.django_db
def test_google_code_requires_its_verifier(google_identity, google_token_endpoint):
    response = APIClient().post(
        "/api/v1/auth/google/", {"code": "auth-code"}, format="json"
    )

    assert response.status_code == 400
    assert google_token_endpoint["sent"] is None


@pytest.mark.django_db
def test_google_login_refuses_both_or_neither(google_identity, google_token_endpoint):
    both = APIClient().post(
        "/api/v1/auth/google/",
        {"credential": "t", "code": "c", "code_verifier": "v"},
        format="json",
    )
    neither = APIClient().post("/api/v1/auth/google/", {}, format="json")

    assert both.status_code == 400
    assert neither.status_code == 400
    assert User.objects.count() == 0


# --- Password reset -------------------------------------------------------


@pytest.mark.django_db
@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
def test_password_reset_sets_the_password_and_revokes_refresh_tokens():
    user = User.objects.create_user(
        username="forgetful", email="forgetful@example.com", password="OriginalPass123"
    )
    EmailAddress.objects.create(
        user=user, email=user.email, primary=True, verified=True
    )

    client = APIClient()
    signed_in = client.post(
        "/api/v1/auth/login/",
        {"login": "forgetful", "password": "OriginalPass123"},
        format="json",
    )
    old_refresh = signed_in.data["refresh"]
    from kvn_notify.models import PushSubscription as Device

    Device.objects.create(user=user, endpoint="https://push.example/old", p256dh="k", auth="a")

    requested = client.post(
        "/api/v1/auth/password/reset/", {"email": user.email}, format="json"
    )
    assert requested.status_code == 200
    assert len(mail.outbox) == 1

    message = mail.outbox[0]
    assert message.subject == "Reset your Trippy password"
    # Both parts are sent, and the text part is what carries the link.
    assert message.alternatives and message.alternatives[0][1] == "text/html"

    key = re.search(r"/auth/reset-password/(?P<key>[-\w]+)", message.body).group("key")

    confirmed = client.post(
        "/api/v1/auth/password/reset/confirm/",
        {"key": key, "new_password": "BrandNewPass456"},
        format="json",
    )
    assert confirmed.status_code == 204, confirmed.data

    assert (
        client.post(
            "/api/v1/auth/login/",
            {"login": "forgetful", "password": "OriginalPass123"},
            format="json",
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/v1/auth/login/",
            {"login": "forgetful", "password": "BrandNewPass456"},
            format="json",
        ).status_code
        == 200
    )
    # A reset is a credential change, so sessions opened before it are over.
    assert (
        client.post(
            "/api/v1/auth/refresh/", {"refresh": old_refresh}, format="json"
        ).status_code
        == 401
    )
    # And so are its devices: a reset may be taking an account back from someone.
    assert not Device.objects.filter(user=user).exists()


@pytest.mark.django_db
@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
def test_password_reset_key_works_only_once():
    user = User.objects.create_user(
        username="onceonly", email="onceonly@example.com", password="OriginalPass123"
    )
    EmailAddress.objects.create(
        user=user, email=user.email, primary=True, verified=True
    )

    client = APIClient()
    client.post("/api/v1/auth/password/reset/", {"email": user.email}, format="json")
    key = re.search(
        r"/auth/reset-password/(?P<key>[-\w]+)", mail.outbox[0].body
    ).group("key")

    first = client.post(
        "/api/v1/auth/password/reset/confirm/",
        {"key": key, "new_password": "BrandNewPass456"},
        format="json",
    )
    second = client.post(
        "/api/v1/auth/password/reset/confirm/",
        {"key": key, "new_password": "ThirdTimePass789"},
        format="json",
    )

    assert first.status_code == 204
    assert second.status_code == 400
    assert "key" in second.data["errors"]


@pytest.mark.django_db
@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
def test_password_reset_does_not_reveal_whether_an_account_exists():
    known = User.objects.create_user(
        username="known", email="known@example.com", password="OriginalPass123"
    )
    EmailAddress.objects.create(
        user=known, email=known.email, primary=True, verified=True
    )

    client = APIClient()
    for_known = client.post(
        "/api/v1/auth/password/reset/", {"email": known.email}, format="json"
    )
    for_stranger = client.post(
        "/api/v1/auth/password/reset/", {"email": "stranger@example.com"}, format="json"
    )

    assert for_known.status_code == for_stranger.status_code == 200
    assert for_known.data == for_stranger.data

    # Both addresses get mail; only the wording differs, and only the owner of
    # the inbox ever sees which one arrived.
    assert len(mail.outbox) == 2
    assert mail.outbox[1].subject == "Password reset attempted for this address"
    assert "/auth/reset-password/" not in mail.outbox[1].body


@pytest.mark.django_db
@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
def test_password_reset_confirm_enforces_password_validation():
    user = User.objects.create_user(
        username="weakpick", email="weakpick@example.com", password="OriginalPass123"
    )
    EmailAddress.objects.create(
        user=user, email=user.email, primary=True, verified=True
    )

    client = APIClient()
    client.post("/api/v1/auth/password/reset/", {"email": user.email}, format="json")
    key = re.search(
        r"/auth/reset-password/(?P<key>[-\w]+)", mail.outbox[0].body
    ).group("key")

    response = client.post(
        "/api/v1/auth/password/reset/confirm/",
        {"key": key, "new_password": "password"},
        format="json",
    )

    assert response.status_code == 400
    assert "new_password" in response.data["errors"]
    user.refresh_from_db()
    assert user.check_password("OriginalPass123")


# --- Email templates ------------------------------------------------------


@pytest.mark.django_db
@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    REQUIRE_VERIFIED_EMAIL=True,
)
def test_verification_email_is_branded_and_multipart():
    APIClient().post(
        "/api/v1/auth/register/",
        {
            "username": "brandcheck",
            "email": "brandcheck@example.com",
            "password": "StrongPass123",
            "accept_terms": True,
        },
        format="json",
    )

    message = mail.outbox[0]
    # The Site row is Django's default, so an unset prefix would read
    # "[example.com] ..." on every email that goes out.
    assert message.subject == "Confirm your email to start using Trippy"
    assert "example.com]" not in message.subject

    assert message.alternatives, "expected an HTML alternative"
    html = message.alternatives[0][0]
    assert message.alternatives[0][1] == "text/html"
    assert "/auth/verify-email/" in message.body
    assert "/auth/verify-email/" in html
    # The button is unusable in some clients, so the link is repeated as text.
    assert html.count("/auth/verify-email/") >= 2


# --- Mail transport failures ----------------------------------------------
#
# The SMTP backend raises when the server refuses us or cannot be reached.
# These assert what each endpoint does when that happens, which is the
# difference between a confusing 500 and a state the caller can recover from.


@pytest.fixture
def broken_mail(monkeypatch):
    def refuse(*args, **kwargs):
        raise smtplib.SMTPSenderRefused(553, b"Sender address rejected", "x@y.z")

    monkeypatch.setattr(
        "django.core.mail.backends.smtp.EmailBackend.send_messages", refuse
    )


@pytest.mark.django_db
@override_settings(REQUIRE_VERIFIED_EMAIL=True, EMAIL_BACKEND="django.core.mail.backends.smtp.EmailBackend")
def test_registration_is_rolled_back_when_the_email_cannot_be_sent(broken_mail):
    response = APIClient().post(
        "/api/v1/auth/register/",
        {
            "username": "stranded",
            "email": "stranded@example.com",
            "password": "StrongPass123",
            "accept_terms": True,
        },
        format="json",
    )

    assert response.status_code == 503, response.data

    # Nothing is left behind. Verification is mandatory, so a committed user
    # here could never log in, and the taken address would block a retry.
    assert not User.objects.filter(username="stranded").exists()
    assert not EmailAddress.objects.filter(email="stranded@example.com").exists()

    # Which means registering again works once mail is back.
    monkeypatched = APIClient()
    with override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend"):
        retry = monkeypatched.post(
            "/api/v1/auth/register/",
            {
                "username": "stranded",
                "email": "stranded@example.com",
                "password": "StrongPass123",
                "accept_terms": True,
            },
            format="json",
        )
    assert retry.status_code == 201, retry.data


@pytest.mark.django_db
@override_settings(EMAIL_BACKEND="django.core.mail.backends.smtp.EmailBackend")
def test_password_reset_reports_a_mail_outage_without_revealing_the_account(broken_mail):
    user = User.objects.create_user(
        username="outage", email="outage@example.com", password="OriginalPass123"
    )
    EmailAddress.objects.create(user=user, email=user.email, primary=True, verified=True)

    client = APIClient()
    known = client.post("/api/v1/auth/password/reset/", {"email": user.email}, format="json")
    unknown = client.post(
        "/api/v1/auth/password/reset/", {"email": "nobody@example.com"}, format="json"
    )

    # Both branches send mail, so the outage looks identical either way and
    # saying so leaks nothing.
    assert known.status_code == unknown.status_code == 503
    assert known.data == unknown.data


@pytest.mark.django_db
@override_settings(EMAIL_BACKEND="django.core.mail.backends.smtp.EmailBackend")
def test_resend_verification_stays_quiet_when_mail_is_down(broken_mail):
    user = User.objects.create_user(
        username="quiet", email="quiet@example.com", password="OriginalPass123"
    )
    EmailAddress.objects.create(user=user, email=user.email, primary=True, verified=False)

    client = APIClient()
    real = client.post("/api/v1/auth/resend-verification/", {"login": "quiet"}, format="json")
    fake = client.post("/api/v1/auth/resend-verification/", {"login": "ghost"}, format="json")

    # Only the real account triggers a send, so a 503 here would identify it.
    assert real.status_code == fake.status_code == 200
    assert real.data == fake.data
