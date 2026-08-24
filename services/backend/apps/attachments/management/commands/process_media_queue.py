import time

from django.conf import settings
from django.core.management.base import BaseCommand

from apps.attachments.processing import process_next_media


class Command(BaseCommand):
    help = "Process pending trip media photos."

    def add_arguments(self, parser):
        parser.add_argument(
            "--once",
            action="store_true",
            help="Drain the current queue and exit.",
        )
        parser.add_argument(
            "--poll-interval",
            type=float,
            default=settings.MEDIA_PROCESSING_POLL_SECONDS,
            help="Seconds to wait when the queue is empty.",
        )

    def handle(self, *args, **options):
        poll_interval = options["poll_interval"]
        if poll_interval <= 0:
            raise ValueError("poll-interval must be greater than zero.")

        while True:
            processed = process_next_media()
            if not processed and options["once"]:
                return
            if not processed:
                time.sleep(poll_interval)
