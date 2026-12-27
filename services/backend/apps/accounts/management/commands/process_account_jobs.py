import time

from django.conf import settings
from django.core.management.base import BaseCommand

from apps.accounts.jobs import process_next_account_job


class Command(BaseCommand):
    help = "Run due account deletions, exports, storage cleanup, and forgetting who was active."

    def add_arguments(self, parser):
        parser.add_argument(
            "--once",
            action="store_true",
            help="Drain what is currently due and exit.",
        )
        parser.add_argument(
            "--poll-interval",
            type=float,
            default=settings.ACCOUNT_JOB_POLL_SECONDS,
            help="Seconds to wait when there is nothing to do.",
        )

    def handle(self, *args, **options):
        poll_interval = options["poll_interval"]
        if poll_interval <= 0:
            raise ValueError("poll-interval must be greater than zero.")

        while True:
            worked = process_next_account_job()
            if not worked and options["once"]:
                return
            if not worked:
                time.sleep(poll_interval)
