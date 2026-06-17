from django.contrib.auth import get_user_model
from django.db.models import Q
from rest_framework import serializers

from .services import issue_auth_tokens, is_email_verified

User = get_user_model()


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
