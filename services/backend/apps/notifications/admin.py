from django.contrib import admin

from .models import ItemReminder, NotificationSetting, PushSubscription


@admin.register(PushSubscription)
class PushSubscriptionAdmin(admin.ModelAdmin):
    list_display = ("user", "user_agent", "last_seen_at", "last_failed_at", "created_at")
    list_filter = ("created_at",)
    search_fields = ("user__username", "user__email", "user_agent", "endpoint")
    list_select_related = ("user",)
    readonly_fields = ("endpoint", "p256dh", "auth")


@admin.register(NotificationSetting)
class NotificationSettingAdmin(admin.ModelAdmin):
    list_display = ("user", "reminders_enabled", "updated_at")
    list_filter = ("reminders_enabled",)
    search_fields = ("user__username", "user__email")
    list_select_related = ("user",)


@admin.register(ItemReminder)
class ItemReminderAdmin(admin.ModelAdmin):
    """Read-mostly: for seeing why something did or did not arrive."""

    list_display = ("user", "item", "send_at", "status", "sent_at")
    list_filter = ("status",)
    search_fields = ("user__username", "item__title", "item__trip__title")
    list_select_related = ("user", "item")
    readonly_fields = ("sent_at", "error")
