from django.conf import settings
from allauth.account import app_settings as account_settings
from allauth.account.adapter import DefaultAccountAdapter


class TrippyAccountAdapter(DefaultAccountAdapter):
    """Points allauth's emailed links at the Next.js app rather than Django.

    Both links carry an opaque key that only the backend can interpret, so the
    frontend screens hand it straight back to the API.
    """

    def get_email_confirmation_url(self, request, emailconfirmation):
        base_url = settings.FRONTEND_APP_URL.rstrip("/")
        return f"{base_url}/auth/verify-email/{emailconfirmation.key}"

    def get_reset_password_from_key_url(self, key):
        base_url = settings.FRONTEND_APP_URL.rstrip("/")
        return f"{base_url}/auth/reset-password/{key}"

    def send_mail(self, template_prefix, email, context):
        """Adds how long each link lasts, so the templates can say so.

        allauth does not put the expiries in the context, and the two are
        configured independently even though both default to three days.
        """
        context = {
            **context,
            "confirmation_expiry_days": account_settings.EMAIL_CONFIRMATION_EXPIRE_DAYS,
            "reset_expiry_days": settings.PASSWORD_RESET_TIMEOUT // 86400,
        }
        return super().send_mail(template_prefix, email, context)
