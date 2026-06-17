from django.conf import settings
from allauth.account.adapter import DefaultAccountAdapter


class TriplineAccountAdapter(DefaultAccountAdapter):
    def get_email_confirmation_url(self, request, emailconfirmation):
        base_url = settings.FRONTEND_APP_URL.rstrip("/")
        return f"{base_url}/auth/verify-email/{emailconfirmation.key}"
