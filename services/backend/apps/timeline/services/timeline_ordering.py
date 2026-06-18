from django.db.models import Case, DateTimeField, F, IntegerField, Value, When
from django.db.models.functions import Coalesce

from .placement import apply_effective_timeline_order


def get_timeline_queryset(queryset, view_mode="chronological"):
    queryset = queryset.annotate(
        sort_datetime=Case(
            When(
                occurrence_kind="check_in",
                be_there_at__isnull=True,
                start_at__isnull=True,
                end_at__isnull=True,
                plan__check_in_opens_at__isnull=False,
                then=F("plan__check_in_opens_at"),
            ),
            When(
                occurrence_kind="check_out",
                be_there_at__isnull=True,
                start_at__isnull=True,
                end_at__isnull=True,
                plan__check_out_by_at__isnull=False,
                then=F("plan__check_out_by_at"),
            ),
            default=Coalesce("be_there_at", "start_at", "end_at"),
            output_field=DateTimeField(),
        ),
        undated_rank=Case(
            When(
                be_there_at__isnull=True,
                start_at__isnull=True,
                end_at__isnull=True,
                plan__check_in_opens_at__isnull=True,
                plan__check_out_by_at__isnull=True,
                then=Value(1),
            ),
            default=Value(0),
            output_field=IntegerField(),
        ),
        fallback_created_at=F("created_at"),
    )

    if view_mode == "manual":
        return queryset.order_by(
            "manual_order",
            "undated_rank",
            "sort_datetime",
            "fallback_created_at",
        )

    return queryset.order_by(
        "undated_rank",
        "sort_datetime",
        "manual_order",
        "fallback_created_at",
    )


def get_timeline_items(queryset, view_mode="chronological"):
    base_items = list(get_timeline_queryset(queryset, view_mode=view_mode))
    return apply_effective_timeline_order(base_items, view_mode=view_mode)
