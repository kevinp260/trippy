import os
import time

from django.conf import settings
from django.core.management.base import BaseCommand

from apps.attachments.copies import make_next_copies, retry_copies, waiting_for_copies
from apps.attachments.models import MediaAsset
from apps.attachments.processing import process_next_media


class Command(BaseCommand):
    help = "Process pending trip media photos, then make smaller copies of photos."

    def add_arguments(self, parser):
        parser.add_argument(
            "--once",
            action="store_true",
            help="Drain the current queue and exit.",
        )
        parser.add_argument(
            "--status",
            action="store_true",
            help="Say how many photos have their smaller copies, and exit.",
        )
        parser.add_argument(
            "--retry",
            action="store_true",
            help="Put the photos that were given up on back in line, and exit.",
        )
        parser.add_argument(
            "--poll-interval",
            type=float,
            default=settings.MEDIA_PROCESSING_POLL_SECONDS,
            help="Seconds to wait when the queue is empty.",
        )

    def handle(self, *args, **options):
        if options["status"]:
            self.report()
            return
        if options["retry"]:
            self.stdout.write(f"Back in line: {retry_copies()}.")
            return
        poll_interval = options["poll_interval"]
        if poll_interval <= 0:
            raise ValueError("poll-interval must be greater than zero.")

        # Behind everything that somebody is waiting for on the same machine.
        os.nice(10)
        while True:
            processed = process_next_media() or make_next_copies()
            if not processed and options["once"]:
                return
            if not processed:
                time.sleep(poll_interval)

    def report(self):
        photos = MediaAsset.objects.filter(media_type=MediaAsset.MediaType.PHOTO)
        videos = MediaAsset.objects.filter(media_type=MediaAsset.MediaType.VIDEO)
        made = photos.filter(copies_made_at__isnull=False).count()
        waiting = waiting_for_copies().count()
        self.stdout.write(
            f"Photos with smaller copies: {made} of {photos.count()}. Still to do: {waiting}.\n"
            f"Videos with a picture: {videos.exclude(small_file='').count()} of {videos.count()}."
        )
