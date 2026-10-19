from django.contrib import admin

from .models import ItemReminder

# Devices, sent notifications and their deliveries are under kvn-notify's own
# section of the admin.


@admin.register(ItemReminder)
class ItemReminderAdmin(admin.ModelAdmin):
    """Read-mostly: for seeing why something did or did not arrive."""

    list_display = ("user", "item", "send_at", "status", "sent_at")
    list_filter = ("status",)
    search_fields = ("user__username", "item__title", "item__trip__title")
    list_select_related = ("user", "item")
    readonly_fields = ("sent_at", "error")
