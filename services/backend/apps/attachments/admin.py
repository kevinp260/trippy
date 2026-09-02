from django.contrib import admin

from apps.accounts.admin import format_bytes

from .models import MediaAsset


@admin.register(MediaAsset)
class MediaAssetAdmin(admin.ModelAdmin):
    """Read-only: for finding what is filling a trip, not for editing it.

    Media rows own a file in object storage, and changing one here would leave
    the row and the stored bytes disagreeing. Deletion is allowed because it
    goes through the model's post_delete signal, which removes the file too.
    """

    list_display = (
        "__str__",
        "trip",
        "media_type",
        "compression",
        "readable_size",
        "processing_status",
        "created_at",
    )
    list_filter = ("media_type", "compression", "processing_status")
    search_fields = ("title", "original_filename", "trip__title", "owner__username")
    ordering = ("-size_bytes",)
    list_select_related = ("trip", "owner", "place")

    @admin.display(description="Size", ordering="size_bytes")
    def readable_size(self, media):
        return format_bytes(media.size_bytes)

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
