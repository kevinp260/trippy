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
