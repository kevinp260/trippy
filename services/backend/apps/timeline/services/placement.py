from __future__ import annotations

from apps.timeline.models import TimelineItem, TimelineOccurrencePlacement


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
    return (
        item.type == TimelineItem.ItemType.HOTEL
        and item.occurrence_kind
        in {
            TimelineItem.OccurrenceKind.CHECK_IN,
            TimelineItem.OccurrenceKind.CHECK_OUT,
        }
    )


def item_has_exact_chronology(item: TimelineItem) -> bool:
    if not item_supports_sticky_placement(item):
        return bool(item.be_there_at or item.start_at or item.end_at)
    return bool(item.start_at)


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
