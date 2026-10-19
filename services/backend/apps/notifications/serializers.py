from rest_framework import serializers

from .models import ItemReminder


class DeviceSerializer(serializers.Serializer):
    """One browser that receives this person's reminders (a kvn-notify device).

    `endpoint` is the person's own subscription address. The settings page uses
    it to tell which row is the browser it is running in.
    """

    id = serializers.IntegerField()
    name = serializers.CharField(source="label")
    endpoint = serializers.CharField()
    user_agent = serializers.CharField()
    active = serializers.BooleanField()
    last_success_at = serializers.DateTimeField(allow_null=True)
    created_at = serializers.DateTimeField()


class NotificationSettingSerializer(serializers.Serializer):
    reminders_enabled = serializers.BooleanField()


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
