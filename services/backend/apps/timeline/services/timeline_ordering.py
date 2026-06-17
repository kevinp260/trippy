from django.db.models import Case, DateTimeField, F, IntegerField, Value, When
from django.db.models.functions import Coalesce


def get_timeline_queryset(queryset, view_mode="chronological"):
    queryset = queryset.annotate(
        sort_datetime=Coalesce("be_there_at", "start_at", "end_at"),
        undated_rank=Case(
            When(
                be_there_at__isnull=True,
                start_at__isnull=True,
                end_at__isnull=True,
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
