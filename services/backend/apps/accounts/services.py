import logging
import smtplib

import requests
from django.conf import settings
from django.contrib.auth.models import User

from allauth.account import app_settings as account_settings
from allauth.account.adapter import get_adapter as account_get_adapter
from allauth.account.internal.flows import password_reset
from allauth.account.models import EmailAddress
from allauth.account.utils import setup_user_email, url_str_to_user_pk
from allauth.socialaccount.adapter import get_adapter as social_get_adapter
from allauth.socialaccount.models import SocialAccount
from allauth.utils import generate_unique_username
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)
from rest_framework_simplejwt.tokens import RefreshToken

logger = logging.getLogger(__name__)

GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"


# What a broken or unreachable mail transport raises: smtplib for a server that
# refuses us, OSError for DNS and connection failures. Callers that create or
# change state need to tell these apart from a bug.
EMAIL_TRANSPORT_ERRORS = (OSError, smtplib.SMTPException)


def get_primary_email_address(user):
    return (
        EmailAddress.objects.filter(user=user, email__iexact=user.email)
        .order_by("-primary", "id")
        .first()
    )


def ensure_primary_email_address(request, user):
    primary_email = get_primary_email_address(user)
    if primary_email is None:
        primary_email = setup_user_email(request, user, [])
    if primary_email is None:
        primary_email = EmailAddress.objects.get(user=user, primary=True)
    return primary_email


def is_email_verified(user):
    primary_email = get_primary_email_address(user)
    return bool(primary_email and primary_email.verified)


def send_verification_email(request, user, signup=False):
    primary_email = ensure_primary_email_address(request, user)
    primary_email.send_confirmation(request, signup=signup)
    return primary_email


def issue_auth_tokens(user):
    refresh = RefreshToken.for_user(user)
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
    }


def resolve_google_identity(request, credential):
    """Verifies a Google ID token and returns its claims.

    allauth checks the signature against Google's published certificates and
    validates the issuer and the audience against the configured client id, so
    a token minted for someone else's app is rejected here.
    """
    provider = social_get_adapter().get_provider(request, "google")
    social_login = provider.verify_token(request, {"id_token": credential})
    return social_login.account.extra_data


class GoogleCodeExchangeError(Exception):
    """Google refused the authorization code. Carries nothing the caller shows."""


def exchange_google_code(code, code_verifier):
    """Trades an authorization code for the ID token the rest of this flow wants.

    The browser never sees a token: it carries an opaque code back to our own
    callback, which hands it here with the PKCE verifier. What comes back goes
    straight into `resolve_google_identity`, so every check and every account
    rule downstream is the same as for the widget flow that preceded this.

    `redirect_uri` is sent again and must match the one the code was issued
    for — Google's own guard against a code stolen mid-flight being redeemed
    somewhere else.
    """
    if not settings.GOOGLE_OAUTH_CLIENT_ID or not settings.GOOGLE_OAUTH_CLIENT_SECRET:
        raise GoogleCodeExchangeError("Google sign-in is not configured.")

    try:
        response = requests.post(
            GOOGLE_TOKEN_ENDPOINT,
            data={
                "code": code,
                "client_id": settings.GOOGLE_OAUTH_CLIENT_ID,
                "client_secret": settings.GOOGLE_OAUTH_CLIENT_SECRET,
                "redirect_uri": settings.GOOGLE_OAUTH_REDIRECT_URI,
                "grant_type": "authorization_code",
                "code_verifier": code_verifier,
            },
            timeout=10,
        )
    except requests.RequestException as exc:
        raise GoogleCodeExchangeError("Could not reach Google.") from exc

    if response.status_code != 200:
        # Logged rather than returned: the body names our own misconfiguration
        # (redirect_uri_mismatch, invalid_client) and is not the caller's.
        logger.warning("Google code exchange failed: %s %s", response.status_code, response.text[:300])
        raise GoogleCodeExchangeError("Google rejected that sign-in.")

    id_token = response.json().get("id_token")
    if not id_token:
        raise GoogleCodeExchangeError("Google returned no ID token.")
    return id_token


def find_user_for_google(uid, email):
    """The account a Google identity belongs to, or None for a new one.

    A previously linked identity wins. Failing that the address is matched,
    which is what links Google to an account that was registered with a
    password. That is only safe because the caller has already checked Google's
    own email_verified claim, so the address is proven, not merely asserted.
    """
    linked = (
        SocialAccount.objects.filter(provider="google", uid=uid)
        .select_related("user")
        .order_by("id")
        .first()
    )
    if linked is not None:
        return linked.user

    # User.email carries no database uniqueness, only serializer checks, so
    # order deterministically rather than assuming a single row.
    return User.objects.filter(email__iexact=email).order_by("id").first()


def create_user_for_google(email, given_name, family_name):
    user = User(
        username=generate_unique_username([given_name, email.split("@")[0], "user"]),
        email=email,
        first_name=given_name or "",
        last_name=family_name or "",
    )
    # Sign-in is through Google. A usable password would have to be set through
    # the reset flow, which requires proving the address anyway.
    user.set_unusable_password()
    user.save()
    return user


def link_google_account(user, uid, email, extra_data):
    """Attaches the Google identity and marks the address verified."""
    SocialAccount.objects.get_or_create(
        provider="google",
        uid=uid,
        defaults={"user": user, "extra_data": extra_data},
    )

    address = get_primary_email_address(user)
    if address is None:
        address = EmailAddress.objects.create(
            user=user,
            email=email,
            verified=True,
            primary=not EmailAddress.objects.filter(user=user, primary=True).exists(),
        )
    elif not address.verified:
        address.verified = True
        address.save(update_fields=["verified"])
    return address


def _reset_token_generator():
    return account_settings.PASSWORD_RESET_TOKEN_GENERATOR()


def users_for_password_reset(email):
    """Accounts that can be reset with this address.

    Matches allauth's own EmailAddress rows first, then falls back to
    User.email for accounts that predate a row being created for them.
    """
    matches = list(
        User.objects.filter(emailaddress__email__iexact=email).order_by("id").distinct()
    )
    if matches:
        return matches
    return list(User.objects.filter(email__iexact=email).order_by("id"))


def send_password_reset(request, email, users):
    """Sends the reset link, or the no-account notice.

    allauth's request_password_reset() would handle the empty case itself, but
    its unknown-account mail reverses "account_signup", and allauth's own URLs
    are deliberately not routed here. So that branch is handled directly.
    """
    if users:
        password_reset.request_password_reset(
            request, email, users, _reset_token_generator()
        )
        return

    signup_url = f"{settings.FRONTEND_APP_URL.rstrip('/')}/register"
    account_get_adapter().send_mail(
        "account/email/unknown_account",
        email,
        {"request": request, "email": email, "signup_url": signup_url},
    )


def user_for_password_reset_key(key):
    """The user a reset key belongs to, or None if it is invalid or expired.

    allauth hands out an opaque "{uidb36}-{token}" key; only it knows the two
    halves, so both are checked here with the same generator that made them.
    """
    if not key or "-" not in key:
        return None

    uid, _, token = key.partition("-")
    try:
        user_pk = url_str_to_user_pk(uid)
    except (ValueError, TypeError):
        return None

    user = User.objects.filter(pk=user_pk).first()
    if user is None:
        return None
    if not _reset_token_generator().check_token(user, token):
        return None
    return user


def sign_out_everywhere(user, *, keep_device: str = ""):
    """End every session and stop reminders reaching the devices behind them.

    Every refresh token is revoked, including the caller's: the password route
    signs this browser straight back in. Push devices go too, except
    `keep_device`, the endpoint of the browser asking, which stays signed in.
    """
    from kvn_notify.models import PushSubscription, endpoint_hash

    for outstanding in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=outstanding)
    devices = PushSubscription.objects.filter(user=user)
    if keep_device:
        devices = devices.exclude(endpoint_hash=endpoint_hash(keep_device))
    devices.delete()


def reset_user_password(user, new_password):
    """Sets the password and signs out everywhere.

    A reset is how someone gets back into an account they lost, possibly to
    someone else, so unlike a change it never leaves other sessions or devices
    behind.
    """
    password_reset.reset_password(user, new_password)
    sign_out_everywhere(user)
