"""Copy push devices and the reminders switch into kvn-notify.

Every browser that had turned reminders on keeps receiving them without asking
again: the subscription (endpoint and keys) is the browser's own and is signed
for with the same VAPID pair, so it moves as it is. A switched-off account
becomes kvn-notify's preference for the reminder type.

The old tables are left in place and no longer used; a later migration drops
them once this has run in production. Running this twice changes nothing.
"""

from django.db import migrations
from django.utils import timezone
from kvn_notify.devices import describe_user_agent
from kvn_notify.models import endpoint_hash

ITEM_REMINDER = "trip.item_reminder"


def copy_forward(apps, schema_editor):
    Old = apps.get_model("notifications", "PushSubscription")
    New = apps.get_model("kvn_notify", "PushSubscription")
    OldSetting = apps.get_model("notifications", "NotificationSetting")
    Preference = apps.get_model("kvn_notify", "Preference")

    for old in Old.objects.all().iterator():
        New.objects.update_or_create(
            endpoint_hash=endpoint_hash(old.endpoint),
            defaults={
                "user_id": old.user_id,
                "endpoint": old.endpoint,
                "p256dh": old.p256dh,
                "auth": old.auth,
                "user_agent": old.user_agent[:512],
                "device_name": describe_user_agent(old.user_agent),
                "active": True,
                "last_success_at": old.last_seen_at,
            },
        )
    # Keep each device's original "added" date (auto_now_add ignores defaults).
    for old in Old.objects.all().iterator():
        New.objects.filter(endpoint_hash=endpoint_hash(old.endpoint)).update(created_at=old.created_at)

    for setting in OldSetting.objects.filter(reminders_enabled=False).iterator():
        Preference.objects.update_or_create(
            user_id=setting.user_id,
            type=ITEM_REMINDER,
            channel="push",
            defaults={"enabled": False, "updated_at": timezone.now()},
        )


class Migration(migrations.Migration):
    dependencies = [
        ("notifications", "0001_initial"),
        ("kvn_notify", "0002_pushsubscription_device_name"),
    ]

    operations = [
        # Going back leaves kvn-notify's copies alone; the old rows were never removed.
        migrations.RunPython(copy_forward, migrations.RunPython.noop),
    ]
