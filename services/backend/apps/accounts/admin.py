"""Assigning storage plans by hand, until there is a checkout.

The plan is edited on the person rather than as its own list, because that is
where you go looking when you want to give someone more room.
"""

from django.contrib import admin
from django.contrib.auth import get_user_model
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin

from .models import UserPlan
from .storage import account_allowance_bytes, account_used_bytes, format_bytes


User = get_user_model()


class UserPlanInline(admin.StackedInline):
    model = UserPlan
    can_delete = True
    extra = 0
    max_num = 1
    verbose_name_plural = "Storage plan"
    fields = (
        "plan",
        "per_trip_override_bytes",
        "account_override_bytes",
        "note",
        "usage",
    )
    readonly_fields = ("usage",)

    @admin.display(description="Account usage")
    def usage(self, instance):
        if instance.pk is None:
            return "Save the plan to see usage."
        user = instance.user
        used = account_used_bytes(user)
        allowance = account_allowance_bytes(user)
        share = (used / allowance * 100) if allowance else 0
        return f"{format_bytes(used)} of {format_bytes(allowance)} ({share:.1f}%)"


class UserAdmin(DjangoUserAdmin):
    inlines = (UserPlanInline,)
    list_display = (
        "username",
        "email",
        "storage_plan_name",
        "account_usage",
        "is_staff",
    )

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("storage_plan")

    @admin.display(description="Plan")
    def storage_plan_name(self, user):
        plan = getattr(user, "storage_plan", None)
        # No row means the default plan, not a missing one — say so rather than
        # showing a blank that reads like something failed to load.
        return plan.plan if plan else "free (default)"

    @admin.display(description="Storage used")
    def account_usage(self, user):
        return f"{format_bytes(account_used_bytes(user))} of {format_bytes(account_allowance_bytes(user))}"


admin.site.unregister(User)
admin.site.register(User, UserAdmin)
