from rest_framework.exceptions import APIException


class EmailVerificationRequired(APIException):
    status_code = 403
    default_code = "email_verification_required"
    default_detail = "Verify your email to continue."

    def __init__(self, email=None, detail=None):
        super().__init__(
            detail
            or {
                "detail": self.default_detail,
                "code": self.default_code,
                "email": email,
                "can_resend": True,
            }
        )


class AccountScheduledForDeletion(APIException):
    """The account is inside its deletion window and is read-only until it leaves it."""

    status_code = 403
    default_code = "account_scheduled_for_deletion"

    def __init__(self, scheduled_for=None):
        super().__init__("This account is scheduled for deletion.")
        self.detail = {
            "detail": "This account is scheduled for deletion.",
            "code": self.default_code,
            "scheduled_for": scheduled_for,
        }
