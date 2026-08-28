from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.conf import settings
from rest_framework import serializers

from .services import ensure_primary_email_address, is_email_verified, send_verification_email


User = get_user_model()


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = ("id", "username", "email", "password", "first_name", "last_name")
        read_only_fields = ("id",)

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
        username = validated_data.pop("username", "") or validated_data.get("email")
        user = User(**validated_data, username=username)
        user.set_password(password)
        user.save()
        ensure_primary_email_address(self.context["request"], user)
        if settings.REQUIRE_VERIFIED_EMAIL:
            send_verification_email(self.context["request"], user, signup=True)
        return user


class UserSerializer(serializers.ModelSerializer):
    email_verified = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ("id", "username", "email", "first_name", "last_name", "email_verified")
        read_only_fields = fields

    def get_email_verified(self, obj):
        return is_email_verified(obj)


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
