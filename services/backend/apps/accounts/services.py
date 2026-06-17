from allauth.account.models import EmailAddress
from allauth.account.utils import setup_user_email
from rest_framework_simplejwt.tokens import RefreshToken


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
