from __future__ import annotations

from datetime import datetime


def hotel_fallback_anchor(item) -> datetime | None:
    if getattr(item, "type", None) != "hotel":
        return None

    occurrence_kind = getattr(item, "occurrence_kind", None)
    if occurrence_kind == "check_in":
        return getattr(item.plan, "check_in_opens_at", None) if getattr(item, "plan", None) else None
    if occurrence_kind == "check_out":
        return getattr(item.plan, "check_out_by_at", None) if getattr(item, "plan", None) else None
    return None


def dict_hotel_fallback_anchor(item: dict) -> str | None:
    if item.get("type") != "hotel":
        return None

    occurrence_kind = item.get("occurrence_kind")
    if occurrence_kind == "check_in":
        return item.get("check_in_opens_at")
    if occurrence_kind == "check_out":
        return item.get("check_out_by_at")
    return None


def item_next_anchor(item) -> datetime | None:
    return item.be_there_at or item.start_at or item.end_at or hotel_fallback_anchor(item)


def item_current_anchor(item) -> datetime | None:
    return item.end_at or item.start_at or item.be_there_at or hotel_fallback_anchor(item)


def dict_next_anchor(item: dict) -> tuple[str | None, bool]:
    if item.get("be_there_at"):
        return item["be_there_at"], False
    if item.get("start_at"):
        return item["start_at"], False
    if item.get("end_at"):
        return item["end_at"], False
    fallback = dict_hotel_fallback_anchor(item)
    return fallback, bool(fallback)


def dict_current_anchor(item: dict) -> tuple[str | None, bool]:
    if item.get("end_at"):
        return item["end_at"], False
    if item.get("start_at"):
        return item["start_at"], False
    if item.get("be_there_at"):
        return item["be_there_at"], False
    fallback = dict_hotel_fallback_anchor(item)
    return fallback, bool(fallback)
