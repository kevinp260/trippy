from django.conf import settings
from rest_framework import serializers

from apps.trips.serializers import TripSerializer

from .models import TripMembership, TripShareLink


class ShareUserSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    username = serializers.CharField()
    email = serializers.EmailField()


class TripMembershipSerializer(serializers.ModelSerializer):
    user = ShareUserSerializer(read_only=True)

    class Meta:
        model = TripMembership
        fields = ("id", "user", "role", "created_at")
        read_only_fields = fields


class TripMembershipUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = TripMembership
        fields = ("role",)


class TripShareLinkSerializer(serializers.ModelSerializer):
    join_url = serializers.SerializerMethodField()

    class Meta:
        model = TripShareLink
        fields = ("id", "token", "role", "is_active", "join_url", "created_at", "expires_at")
        read_only_fields = fields

    def get_join_url(self, obj):
        base_url = settings.FRONTEND_APP_URL.rstrip("/")
        return f"{base_url}/share/{obj.token}"


class TripShareLinkCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = TripShareLink
        fields = ("role",)

    def to_representation(self, instance):
        return TripShareLinkSerializer(instance, context=self.context).data


class TripCollaboratorsSerializer(serializers.Serializer):
    owner = ShareUserSerializer()
    memberships = TripMembershipSerializer(many=True)


class TripShareJoinResponseSerializer(serializers.Serializer):
    detail = serializers.CharField()
    trip = TripSerializer()
    membership = TripMembershipSerializer(allow_null=True)
