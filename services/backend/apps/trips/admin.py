from django.contrib import admin

from apps.accounts.admin import format_bytes
from apps.accounts.storage import trip_allowance_bytes, trip_used_bytes

from .models import Trip


@admin.register(Trip)
class TripAdmin(admin.ModelAdmin):
    list_display = ("title", "owner", "start_date", "visibility", "storage_usage")
    list_filter = ("visibility", "start_date")
    search_fields = ("title", "owner__username", "owner__email", "main_location")
    readonly_fields = ("storage_usage",)
    autocomplete_fields = ("owner",)
    fieldsets = (
        (None, {
            "fields": (
                "owner",
                "title",
                "description",
                "main_location",
                "start_date",
                "end_date",
                "timezone",
                "currency",
                "cover_image",
                "visibility",
            ),
        }),
        ("Storage", {
            "fields": ("storage_override_bytes", "storage_usage"),
            "description": (
                "Leave the override empty to use the owner's plan. Set it to "
                "raise or lower this trip alone — it beats both the plan and "
                "any per-user override."
            ),
        }),
    )

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("owner__storage_plan")

    @admin.display(description="Storage used")
    def storage_usage(self, trip):
        if trip.pk is None:
            return "—"
        used = trip_used_bytes(trip)
        allowance = trip_allowance_bytes(trip)
        share = (used / allowance * 100) if allowance else 0
        source = "trip override" if trip.storage_override_bytes is not None else "owner's plan"
        return f"{format_bytes(used)} of {format_bytes(allowance)} ({share:.1f}%, from {source})"
