from urllib.parse import urlparse

from rest_framework import serializers
from rest_framework.fields import empty

from apps.attachments.models import TimelineItemAttachment
from apps.sharing.services import trip_role_for_user

from .models import ChecklistItem, TimelineItem, TimelineItemLink


class TimelineItemLinkSerializer(serializers.ModelSerializer):
    class Meta:
        model = TimelineItemLink
        fields = ("id", "label", "url", "link_type", "created_at")
        read_only_fields = ("id", "created_at")

    def validate_url(self, value):
        parsed = urlparse(value)
        if not parsed.scheme:
            raise serializers.ValidationError("Link URLs must include a scheme.")
        if parsed.scheme in {"http", "https"} and not parsed.netloc:
            raise serializers.ValidationError("HTTP links must include a host.")
        return value


class ChecklistItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChecklistItem
        fields = ("id", "text", "is_done", "due_at", "order", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")


class TimelineAttachmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = TimelineItemAttachment
        fields = (
            "id",
            "original_filename",
            "content_type",
            "size_bytes",
            "attachment_type",
            "created_at",
        )
        read_only_fields = fields


class TimelineItemReadSerializer(serializers.ModelSerializer):
    trip_title = serializers.CharField(source="trip.title", read_only=True)
    trip_timezone = serializers.CharField(source="trip.timezone", read_only=True)
    links = TimelineItemLinkSerializer(many=True, read_only=True)
    checklist_items = ChecklistItemSerializer(many=True, read_only=True)
    attachments = TimelineAttachmentSerializer(many=True, read_only=True)
    links_count = serializers.SerializerMethodField()
    attachments_count = serializers.SerializerMethodField()
    checklist_open_count = serializers.SerializerMethodField()
    trip_access_role = serializers.SerializerMethodField()

    class Meta:
        model = TimelineItem
        fields = (
            "id",
            "trip",
            "trip_title",
            "trip_timezone",
            "type",
            "title",
            "description",
            "start_at",
            "end_at",
            "be_there_at",
            "timezone",
            "location_name",
            "address",
            "maps_url",
            "provider_name",
            "reference_code",
            "cost_amount",
            "cost_currency",
            "payment_status",
            "status",
            "manual_order",
            "links_count",
            "attachments_count",
            "checklist_open_count",
            "trip_access_role",
            "links",
            "checklist_items",
            "attachments",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    def get_links_count(self, obj):
        return getattr(obj, "links_count", obj.links.count())

    def get_attachments_count(self, obj):
        return getattr(obj, "attachments_count", obj.attachments.count())

    def get_checklist_open_count(self, obj):
        return getattr(
            obj,
            "checklist_open_count",
            obj.checklist_items.filter(is_done=False).count(),
        )

    def get_trip_access_role(self, obj):
        request = self.context.get("request")
        if request is None:
            return "owner"
        return trip_role_for_user(request.user, obj.trip) or "owner"


class TimelineItemWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = TimelineItem
        fields = (
            "id",
            "trip",
            "type",
            "title",
            "description",
            "start_at",
            "end_at",
            "be_there_at",
            "timezone",
            "location_name",
            "address",
            "maps_url",
            "provider_name",
            "reference_code",
            "cost_amount",
            "cost_currency",
            "payment_status",
            "status",
            "manual_order",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "trip", "created_at", "updated_at")

    def validate(self, attrs):
        start_at = attrs.get("start_at", getattr(self.instance, "start_at", None))
        end_at = attrs.get("end_at", getattr(self.instance, "end_at", None))
        be_there_at = attrs.get("be_there_at", getattr(self.instance, "be_there_at", None))

        if start_at and end_at and end_at < start_at:
            raise serializers.ValidationError(
                {"end_at": ["End time cannot be earlier than start time."]}
            )
        if be_there_at and end_at and be_there_at > end_at:
            raise serializers.ValidationError(
                {"be_there_at": ["Be-there-at cannot be after the item ends."]}
            )

        return attrs

    def to_representation(self, instance):
        return TimelineItemReadSerializer(instance, context=self.context).data


class OptionalBooleanField(serializers.BooleanField):
    def get_value(self, dictionary):
        if self.field_name not in dictionary:
            return empty
        return super().get_value(dictionary)


class TimelineQuerySerializer(serializers.Serializer):
    VIEW_CHOICES = (
        ("chronological", "Chronological"),
        ("manual", "Manual"),
    )

    q = serializers.CharField(required=False, allow_blank=True)
    type = serializers.ChoiceField(
        choices=TimelineItem.ItemType.choices,
        required=False,
    )
    status = serializers.ChoiceField(
        choices=TimelineItem.Status.choices,
        required=False,
    )
    view = serializers.ChoiceField(
        choices=VIEW_CHOICES,
        required=False,
        default="chronological",
    )
    has_links = OptionalBooleanField(required=False)
    has_attachments = OptionalBooleanField(required=False)
    has_open_checklist = OptionalBooleanField(required=False)


class TimelineTodayQuerySerializer(serializers.Serializer):
    date = serializers.DateField(required=False)
    timezone = serializers.CharField(required=False, allow_blank=True)


class TimelineReorderSerializer(serializers.Serializer):
    item_ids = serializers.ListField(
        child=serializers.UUIDField(),
        allow_empty=False,
    )

    def validate_item_ids(self, value):
        if len(value) != len(set(value)):
            raise serializers.ValidationError("Each timeline item can appear only once.")
        return value
