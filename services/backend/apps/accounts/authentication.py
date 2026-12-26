from django.contrib.auth import get_user_model
from django.db.models import Q
from rest_framework import serializers
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken

from .exceptions import AccountScheduledForDeletion, LegalAcceptanceRequired
from .models import SessionCutoff
from .services import issue_auth_tokens, is_email_verified

User = get_user_model()


# What an account inside its deletion window may still reach: enough to see its
# own state, change its mind, take its data, or leave.
DELETION_SAFE_ROUTES = frozenset(
    {
        "auth-me",
        "auth-logout",
        "auth-refresh",
        "account-deletion",
        "account-export",
        "account-export-download",
    }
)

# What an account that owes an acceptance may still reach. Narrower than the
# list above: it can read its own state, accept, or leave, and nothing else.
# Deletion and export are on it because agreeing to a new contract must never be
# the price of walking away from one.
LEGAL_SAFE_ROUTES = DELETION_SAFE_ROUTES | {"account-legal"}


class AccountStateJWTAuthentication(JWTAuthentication):
    """Refuses an account whose standing says it should not be using the app yet.

    Two states qualify: it has asked to be deleted, or it owes agreement to a
    document that using Trippy is conditional on. Each has its own allowlist of
    what it may still reach.

    The check lives in authentication rather than in a permission class because
    a permission is not a choke point here: twenty-seven views set their own
    `permission_classes` and would silently drop a global one. Nothing replaces
    the authenticator except the unauthenticated endpoints, which set
    `authentication_classes = []` and have no user to refuse.

    `is_active` is left alone deliberately. Clearing it would stop SimpleJWT
    and allauth authenticating at all, and signing in is how someone cancels.
    """

    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None

        user, token = result
        # Signed out everywhere after this token was issued: refused at once,
        # not when it expires. The proxy then finds the refresh token revoked
        # too and clears this browser's cookies.
        cutoff = (
            SessionCutoff.objects.filter(user=user)
            .values_list("signed_out_at", flat=True)
            .first()
        )
        if cutoff is not None and token.get("iat", 0) < cutoff.timestamp():
            raise InvalidToken("This session was signed out.")

        match = getattr(request, "resolver_match", None)
        url_name = match.url_name if match is not None else None

        # Deletion is checked first, and wins. Somebody on their way out is not
        # asked to agree to a new contract on the way.
        if url_name not in DELETION_SAFE_ROUTES:
            from .deletion import pending_request_for

            pending = pending_request_for(user)
            if pending is not None:
                raise AccountScheduledForDeletion(scheduled_for=pending.scheduled_for)

        if url_name not in LEGAL_SAFE_ROUTES:
            from .legal import blocking_document

            outstanding = blocking_document(user)
            if outstanding is not None:
                raise LegalAcceptanceRequired(outstanding)

        return result


class EmailOrUsernameTokenSerializer(serializers.Serializer):
    login = serializers.CharField(required=False, allow_blank=False)
    username = serializers.CharField(required=False, allow_blank=False)
    email = serializers.EmailField(required=False)
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    default_error_messages = {
        "invalid_credentials": "That username or email and that password do not match.",
        "missing_login": "Provide a username or email address.",
    }

    def validate(self, attrs):
        identifier = attrs.get("login") or attrs.get("username") or attrs.get("email")
        password = attrs.get("password")

        if not identifier:
            raise serializers.ValidationError(
                {"login": [self.error_messages["missing_login"]]}
            )

        user = (
            User.objects.filter(
                Q(username__iexact=identifier) | Q(email__iexact=identifier)
            )
            .order_by("id")
            .first()
        )

        if user is None or not user.check_password(password):
            raise serializers.ValidationError(
                {"non_field_errors": [self.error_messages["invalid_credentials"]]}
            )

        attrs["user"] = user
        attrs["email_verified"] = is_email_verified(user)
        attrs.update(issue_auth_tokens(user))
        return attrs
