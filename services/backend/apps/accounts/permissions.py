from django.conf import settings
from rest_framework.permissions import BasePermission

from .exceptions import EmailVerificationRequired
from .services import is_email_verified


class HasVerifiedEmailOrVerificationDisabled(BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return True

        if not settings.REQUIRE_VERIFIED_EMAIL:
            return True

        if is_email_verified(request.user):
            return True

        raise EmailVerificationRequired(email=request.user.email)

