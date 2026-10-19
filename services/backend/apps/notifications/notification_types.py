"""The notifications Trippy sends through kvn-notify.

One, for now: an item reminder. Each person sets their own on the items they
care about (see `ItemReminder`), so it can be turned off as a whole but never
needs per-trip choices.
"""

from kvn_notify import NotificationType, register

ITEM_REMINDER = "trip.item_reminder"

register(
    NotificationType(
        key=ITEM_REMINDER,
        title="{title}",
        body="{body}",
        # Relative on purpose: the service worker opens it on Trippy's own
        # origin, which is the frontend's, not the API's.
        url="{url}",
        tag="{tag}",
        channels=["push"],
        urgency="high",
        description="Reminders you set on trip items",
    )
)
