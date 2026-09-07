from django.contrib.auth import get_user_model
from django.db.models import Q
from rest_framework import serializers
from rest_framework_simplejwt.authentication import JWTAuthentication

from .exceptions import AccountScheduledForDeletion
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


class DeletionAwareJWTAuthentication(JWTAuthentication):
    """Refuses an account that has asked to be deleted, outside a small allowlist.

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

        user, _ = result
        match = getattr(request, "resolver_match", None)
        if match is not None and match.url_name in DELETION_SAFE_ROUTES:
            return result

        from .deletion import pending_request_for

        pending = pending_request_for(user)
        if pending is not None:
            raise AccountScheduledForDeletion(scheduled_for=pending.scheduled_for)
        return result


class EmailOrUsernameTokenSerializer(serializers.Serializer):
    login = serializers.CharField(required=False, allow_blank=False)
    username = serializers.CharField(required=False, allow_blank=False)
    email = serializers.EmailField(required=False)
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    default_error_messages = {
        "invalid_credentials": "Unable to log in with the provided credentials.",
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
