from apps.timeline.models import timeline_location_category


def test_timeline_location_category_classifies_existing_item_types():
    assert timeline_location_category("hotel") == "known_location"
    assert timeline_location_category("event") == "known_location"
    assert timeline_location_category("activity") == "known_location"
    assert timeline_location_category("restaurant") == "known_location"
    assert timeline_location_category("flight") == "route"
    assert timeline_location_category("train") == "route"
    assert timeline_location_category("bus") == "route"
    assert timeline_location_category("transport") == "unknown_transfer"
    assert timeline_location_category("reminder") == "non_location"
    assert timeline_location_category("custom") == "non_location"
