from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.conf import settings
from rest_framework import serializers

from .legal import record_acceptance
from .models import LegalAcceptance
from .services import (
    ensure_primary_email_address,
    is_email_verified,
    resolve_google_identity,
    send_verification_email,
    user_for_password_reset_key,
)


User = get_user_model()


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    accept_terms = serializers.BooleanField(write_only=True)

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "password",
            "first_name",
            "last_name",
            "accept_terms",
        )
        read_only_fields = ("id",)

    def validate_accept_terms(self, value):
        # Required rather than defaulted. An account that exists without this
        # having been sent is an account nobody can show agreement for, which is
        # the whole condition this field exists to remove.
        if not value:
            raise serializers.ValidationError(
                "Accept the Terms of Service to create an account."
            )
        return value

    def validate_email(self, value):
        if value and User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return value

    def validate_username(self, value):
        if value and User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("A user with this username already exists.")
        return value

    def validate_password(self, value):
        validate_password(value)
        return value

    def create(self, validated_data):
        password = validated_data.pop("password")
        validated_data.pop("accept_terms")
        username = validated_data.pop("username", "") or validated_data.get("email")
        user = User(**validated_data, username=username)
        user.set_password(password)
        user.save()
        # Both documents, from the one tick. The Terms are agreed to; the
        # Privacy Policy is acknowledged as read, which is what stops the
        # reader being shown it again the moment they get in.
        record_acceptance(
            user,
            settings.LEGAL_DOCUMENTS,
            LegalAcceptance.Source.REGISTRATION,
        )
        ensure_primary_email_address(self.context["request"], user)
        if settings.REQUIRE_VERIFIED_EMAIL:
            send_verification_email(self.context["request"], user, signup=True)
        return user


class UserSerializer(serializers.ModelSerializer):
    email_verified = serializers.SerializerMethodField()
    deletion_scheduled_for = serializers.SerializerMethodField()
    legal = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "email_verified",
            "deletion_scheduled_for",
            "legal",
        )
        read_only_fields = fields

    def get_email_verified(self, obj):
        return is_email_verified(obj)

    def get_deletion_scheduled_for(self, obj):
        """When this account is due to be deleted, or null.

        Carried on the profile because `/auth/me/` is one of the few routes a
        scheduled account may still reach, so the client learns it on the first
        request of every page rather than by having something else refused.
        """
        from .deletion import pending_request_for

        pending = pending_request_for(obj)
        return pending.scheduled_for if pending else None

    def get_legal(self, obj):
        """Which documents this account is behind on, and whether that blocks it.

        Carried here for the same reason as the deletion date: `/auth/me/` is
        one of the few routes an account in this state may still reach, so the
        client finds out on the first request of a page load rather than by
        having the second request refused.
        """
        from .legal import acceptance_state

        return acceptance_state(obj)


class ProfileUpdateSerializer(serializers.ModelSerializer):
    """Writable counterpart to UserSerializer. Email is deliberately excluded:
    changing it has to reset verification and re-send the confirmation, which is
    a separate flow."""

    class Meta:
        model = User
        fields = ("first_name", "last_name", "username")

    def validate_username(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Username cannot be blank.")
        taken = User.objects.filter(username__iexact=value)
        if self.instance is not None:
            taken = taken.exclude(pk=self.instance.pk)
        if taken.exists():
            raise serializers.ValidationError("That username is already taken.")
        return value


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)
    # The "sign out of other devices" box. Off, other sessions and devices
    # carry on as they were.
    sign_out_everywhere = serializers.BooleanField(default=False)
    # This browser's push endpoint, so signing out elsewhere keeps its reminders.
    keep_device = serializers.CharField(required=False, allow_blank=True, max_length=2048)

    def validate_current_password(self, value):
        user = self.context["request"].user
        if not user.check_password(value):
            raise serializers.ValidationError("Does not match your current password.")
        return value

    def validate_new_password(self, value):
        validate_password(value, self.context["request"].user)
        return value


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class ResendVerificationSerializer(serializers.Serializer):
    login = serializers.CharField(required=False, allow_blank=False)


class GoogleLoginSerializer(serializers.Serializer):
    """Either half of the same sign-in.

    `code` is the redirect flow: our own button sends people to Google, and our
    callback brings back a code to redeem here. `credential` is an ID token
    minted in the browser, which is what Google Identity Services produced.
    Exactly one is required.
    """

    credential = serializers.CharField(write_only=True, required=False)
    code = serializers.CharField(write_only=True, required=False)
    code_verifier = serializers.CharField(write_only=True, required=False)

    def validate(self, attrs):
        if bool(attrs.get("credential")) == bool(attrs.get("code")):
            raise serializers.ValidationError(
                "Provide either a Google credential or an authorization code."
            )
        if attrs.get("code") and not attrs.get("code_verifier"):
            raise serializers.ValidationError(
                {"code_verifier": ["Required when signing in with a code."]}
            )
        return attrs


class PasswordResetSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    """Takes allauth's opaque "{uidb36}-{token}" key straight from the link."""

    key = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)

    reset_user = None

    def validate_key(self, value):
        self.reset_user = user_for_password_reset_key(value)
        if self.reset_user is None:
            raise serializers.ValidationError(
                "This reset link is invalid or has expired. Request a new one."
            )
        return value

    def validate_new_password(self, value):
        # Fields validate in declaration order, so the user resolved from the
        # key is already available for the similarity and common-password checks.
        validate_password(value, self.reset_user)
        return value


class AccountDeletionRequestSerializer(serializers.Serializer):
    """Re-authentication for the one action that cannot be undone.

    A password account proves itself with its password. A Google-only account
    has no usable one, so it proves itself the way it signed in.
    """

    current_password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    credential = serializers.CharField(write_only=True, required=False, allow_blank=True)

    def validate(self, attrs):
        user = self.context["request"].user

        if user.has_usable_password():
            password = attrs.get("current_password") or ""
            if not user.check_password(password):
                raise serializers.ValidationError(
                    {"current_password": ["Does not match your current password."]}
                )
            return attrs

        credential = attrs.get("credential") or ""
        if not credential:
            raise serializers.ValidationError(
                {"credential": ["Sign in with Google again to confirm."]}
            )
        try:
            claims = resolve_google_identity(self.context["request"], credential)
        except ValueError as exc:
            raise serializers.ValidationError(
                {"credential": ["That Google sign-in could not be verified."]}
            ) from exc
        if (claims.get("email") or "").lower() != (user.email or "").lower():
            raise serializers.ValidationError(
                {"credential": ["That Google account is not this account."]}
            )
        return attrs


class LegalAcceptanceSerializer(serializers.Serializer):
    """Which documents are being agreed to. The version is never taken from here."""

    documents = serializers.ListField(
        child=serializers.ChoiceField(choices=LegalAcceptance.Document.choices),
        allow_empty=False,
    )
