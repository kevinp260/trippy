import time

from django.conf import settings
from django.core.management.base import BaseCommand

from apps.notifications.services.reminders import remove_retired_devices, send_due_reminders


class Command(BaseCommand):
    help = "Hand timeline reminders that have come due to kvn-notify for delivery."

    def add_arguments(self, parser):
        parser.add_argument(
            "--once",
            action="store_true",
            help="Drain what is currently due and exit.",
        )
        parser.add_argument(
            "--poll-interval",
            type=float,
            default=settings.REMINDER_POLL_SECONDS,
            help="Seconds to wait when nothing is due.",
        )

    def handle(self, *args, **options):
        poll_interval = options["poll_interval"]
        if poll_interval <= 0:
            raise ValueError("poll-interval must be greater than zero.")

        while True:
            sent = send_due_reminders()
            if not sent:
                # Idle: a good moment to drop devices the push service retired.
                remove_retired_devices()
            if not sent and options["once"]:
                return
            if not sent:
                time.sleep(poll_interval)
