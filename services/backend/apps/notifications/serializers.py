from rest_framework import serializers

from .models import ItemReminder, NotificationSetting, PushSubscription


class PushSubscriptionSerializer(serializers.ModelSerializer):
    """What the browser hands over when someone allows notifications.

    `endpoint` and the two keys come straight from `PushSubscription.toJSON()`
    in the browser; nothing here is chosen by the app.
    """

    # The model's `unique=True` on endpoint would otherwise make DRF reject a
    # re-subscribe with a 400 before the view's upsert runs — and re-subscribing
    # is the normal case, not an error: a browser returns the same endpoint
    # every time it is asked. Uniqueness is still enforced by the database.
    endpoint = serializers.URLField(max_length=500, validators=[])

    class Meta:
        model = PushSubscription
        fields = (
            "id",
            "endpoint",
            "p256dh",
            "auth",
            "user_agent",
            "last_seen_at",
            "created_at",
        )
        read_only_fields = ("id", "last_seen_at", "created_at")
        extra_kwargs = {
            # Write-only would be tidier, but the client needs to recognise its
            # own row in the device list, and it already knows its endpoint.
            "p256dh": {"write_only": True},
            "auth": {"write_only": True},
        }


class NotificationSettingSerializer(serializers.ModelSerializer):
    devices = serializers.SerializerMethodField()

    class Meta:
        model = NotificationSetting
        fields = ("reminders_enabled", "devices")

    def get_devices(self, obj):
        return PushSubscriptionSerializer(
            obj.user.push_subscriptions.all(), many=True
        ).data


class ItemReminderSerializer(serializers.ModelSerializer):
    class Meta:
        model = ItemReminder
        fields = ("id", "item", "send_at", "status", "sent_at", "error", "created_at")
        read_only_fields = ("id", "item", "status", "sent_at", "error", "created_at")

    def validate_send_at(self, value):
        # Only on create or when the time actually moves: a reminder that has
        # already fired keeps its past `send_at`, and re-saving the rest of the
        # row should not be rejected because of it.
        if self.instance is None or self.instance.send_at != value:
            from django.utils import timezone

            if value <= timezone.now():
                raise serializers.ValidationError(
                    "Pick a time in the future."
                )
        return value
