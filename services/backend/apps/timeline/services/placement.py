from __future__ import annotations

from apps.timeline.models import TimelineItem, TimelineOccurrencePlacement

PLACEMENT_SUPPORTED_OCCURRENCES = {
    TimelineItem.OccurrenceKind.PLACEHOLDER,
    TimelineItem.OccurrenceKind.DEPARTURE,
    TimelineItem.OccurrenceKind.ARRIVAL,
    TimelineItem.OccurrenceKind.CHECK_IN,
    TimelineItem.OccurrenceKind.CHECK_OUT,
    TimelineItem.OccurrenceKind.EVENT,
    TimelineItem.OccurrenceKind.TRANSFER,
    TimelineItem.OccurrenceKind.REMINDER,
}


def placement_key(occurrence_kind: str, sequence: int) -> tuple[str, int]:
    return occurrence_kind, sequence


def plan_placements_by_key(plan) -> dict[tuple[str, int], TimelineOccurrencePlacement]:
    if plan is None:
        return {}

    cache_name = "_timeline_placements_by_key"
    cached = getattr(plan, cache_name, None)
    if cached is not None:
        return cached

    placements = list(plan.placements.all())
    mapping = {
        placement_key(placement.occurrence_kind, placement.sequence): placement
        for placement in placements
    }
    setattr(plan, cache_name, mapping)
    return mapping


def placement_for_item(item: TimelineItem) -> TimelineOccurrencePlacement | None:
    if not item.plan_id:
        return None
    return plan_placements_by_key(item.plan).get(
        placement_key(item.occurrence_kind, item.sequence)
    )


def item_supports_sticky_placement(item: TimelineItem) -> bool:
    return bool(
        item.plan_id and item.occurrence_kind in PLACEMENT_SUPPORTED_OCCURRENCES
    )


def item_has_exact_chronology(item: TimelineItem) -> bool:
    if (
        item.type == TimelineItem.ItemType.HOTEL
        and item.occurrence_kind
        in {
            TimelineItem.OccurrenceKind.CHECK_IN,
            TimelineItem.OccurrenceKind.CHECK_OUT,
        }
    ):
        return bool(item.start_at)
    return bool(item.be_there_at or item.start_at or item.end_at)


def placement_is_active(item: TimelineItem) -> bool:
    placement = placement_for_item(item)
    return bool(
        placement
        and item_supports_sticky_placement(item)
        and not item_has_exact_chronology(item)
        and placement.mode
        in {
            TimelineOccurrencePlacement.Mode.PIN_AFTER,
            TimelineOccurrencePlacement.Mode.PIN_BEFORE,
        }
        and placement.anchor_item_id
    )


def placement_note(item: TimelineItem) -> str | None:
    placement = placement_for_item(item)
    if not placement_is_active(item) or placement is None or placement.anchor_item is None:
        return None

    anchor_title = placement.anchor_item.display_title or placement.anchor_item.title
    if placement.mode == TimelineOccurrencePlacement.Mode.PIN_AFTER:
        return f"Pinned after {anchor_title}"
    if placement.mode == TimelineOccurrencePlacement.Mode.PIN_BEFORE:
        return f"Pinned before {anchor_title}"
    return None


def exact_chronology_anchor(item: TimelineItem):
    if (
        item.type == TimelineItem.ItemType.HOTEL
        and item.occurrence_kind
        in {
            TimelineItem.OccurrenceKind.CHECK_IN,
            TimelineItem.OccurrenceKind.CHECK_OUT,
        }
    ):
        return item.start_at
    return item.be_there_at or item.start_at or item.end_at


def fallback_window_anchor(item: TimelineItem):
    if not item.plan_id or item.type != TimelineItem.ItemType.HOTEL:
        return None
    if item.occurrence_kind == TimelineItem.OccurrenceKind.CHECK_IN:
        return item.plan.check_in_opens_at or item.plan.check_in_until_at
    if item.occurrence_kind == TimelineItem.OccurrenceKind.CHECK_OUT:
        return item.plan.check_out_by_at
    return None


def display_anchor_for_item(item: TimelineItem, *, visited=None):
    exact_anchor = exact_chronology_anchor(item)
    if exact_anchor:
        return exact_anchor, "exact"

    if placement_is_active(item):
        placement = placement_for_item(item)
        anchor_item = placement.anchor_item if placement else None
        if anchor_item is not None:
            visited = set() if visited is None else set(visited)
            if item.id not in visited:
                visited.add(item.id)
                anchor_value, _source = display_anchor_for_item(
                    anchor_item, visited=visited
                )
                if anchor_value:
                    return anchor_value, "placement"

    window_anchor = fallback_window_anchor(item)
    if window_anchor:
        return window_anchor, "window"

    return None, "none"


def apply_effective_timeline_order(
    items: list[TimelineItem],
    *,
    view_mode: str = "chronological",
) -> list[TimelineItem]:
    ordered_items = list(items)
    if view_mode != "chronological":
        return ordered_items

    movable_items = [item for item in ordered_items if placement_is_active(item)]
    for item in movable_items:
        placement = placement_for_item(item)
        if placement is None or placement.anchor_item_id is None:
            continue

        try:
            item_index = next(
                index for index, entry in enumerate(ordered_items) if entry.id == item.id
            )
            anchor_index = next(
                index
                for index, entry in enumerate(ordered_items)
                if entry.id == placement.anchor_item_id
            )
        except StopIteration:
            continue

        moving_item = ordered_items.pop(item_index)
        if item_index < anchor_index:
            anchor_index -= 1

        insert_at = anchor_index
        if placement.mode == TimelineOccurrencePlacement.Mode.PIN_AFTER:
            insert_at = anchor_index + 1

        ordered_items.insert(insert_at, moving_item)

    return ordered_items
