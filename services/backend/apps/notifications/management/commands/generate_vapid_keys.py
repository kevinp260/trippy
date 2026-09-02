from cryptography.hazmat.primitives import serialization
from django.core.management.base import BaseCommand
from py_vapid import Vapid01
from py_vapid.utils import b64urlencode


class Command(BaseCommand):
    help = "Generate a VAPID keypair for Web Push, ready to paste into an env file."

    def handle(self, *args, **options):
        vapid = Vapid01()
        vapid.generate_keys()

        # The encodings matter and are easy to get wrong. The browser's
        # applicationServerKey is the raw uncompressed point; pywebpush signs
        # with a PKCS8 DER private key. A PEM from `save_key` is neither.
        public = vapid.public_key.public_bytes(
            serialization.Encoding.X962,
            serialization.PublicFormat.UncompressedPoint,
        )
        private = vapid.private_key.private_bytes(
            serialization.Encoding.DER,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )

        self.stdout.write(f"VAPID_PUBLIC_KEY={b64urlencode(public)}")
        self.stdout.write(f"VAPID_PRIVATE_KEY={b64urlencode(private)}")
        self.stdout.write(
            self.style.WARNING(
                "Keep the private key out of version control, and use a "
                "different pair per environment."
            )
        )
