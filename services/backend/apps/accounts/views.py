import logging

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.http import FileResponse, HttpResponseRedirect
from django.utils import timezone
from django.db.models import Q
from rest_framework import generics, status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from allauth.account.models import EmailConfirmationHMAC
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from .authentication import EmailOrUsernameTokenSerializer
from .deletion import deletion_impact, pending_request_for, revoke_sessions
from .legal import acceptance_state, record_acceptance
from .models import (
    AccountDeletionRequest,
    AccountExport,
    LegalAcceptance,
    default_deletion_schedule,
)
from .serializers import (
    AccountDeletionRequestSerializer,
    GoogleLoginSerializer,
    LegalAcceptanceSerializer,
    LogoutSerializer,
    PasswordChangeSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    ResendVerificationSerializer,
    UserSerializer,
)
from .services import (
    EMAIL_TRANSPORT_ERRORS,
    create_user_for_google,
    exchange_google_code,
    find_user_for_google,
    GoogleCodeExchangeError,
    is_email_verified,
    issue_auth_tokens,
    link_google_account,
    resolve_google_identity,
    reset_user_password,
    send_password_reset,
    send_verification_email,
    users_for_password_reset,
    sign_out_everywhere,
)


User = get_user_model()
logger = logging.getLogger(__name__)

MAIL_UNAVAILABLE_DETAIL = (
    "We could not send that email just now. Try again in a few minutes."
)


def build_verification_required_response(email):
    return Response(
        {
            "detail": "Verify your email to continue.",
            "code": "email_verification_required",
            "email": email,
            "can_resend": True,
        },
        status=status.HTTP_403_FORBIDDEN,
    )


class RegisterView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = RegisterSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)

        try:
            # The account and its verification email have to succeed or fail
            # together. Without the rollback a send failure leaves a user who
            # cannot log in, because verification is mandatory, and cannot
            # register again, because the address is now taken.
            with transaction.atomic():
                user = serializer.save()
        except EMAIL_TRANSPORT_ERRORS:
            logger.exception("Verification email failed during registration")
            return Response(
                {"detail": MAIL_UNAVAILABLE_DETAIL},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        response_data = {
            "user": UserSerializer(user).data,
            "requires_verification": settings.REQUIRE_VERIFIED_EMAIL,
        }

        if settings.REQUIRE_VERIFIED_EMAIL:
            response_data["detail"] = (
                "Verification email sent. Confirm your email before logging in."
            )
        else:
            response_data["detail"] = "Account created. You can start using Trippy now."
            response_data.update(issue_auth_tokens(user))

        return Response(response_data, status=status.HTTP_201_CREATED)


class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = EmailOrUsernameTokenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        if (
            settings.REQUIRE_VERIFIED_EMAIL
            and not serializer.validated_data["email_verified"]
        ):
            return build_verification_required_response(
                serializer.validated_data["user"].email
            )

        return Response(
            {
                "access": serializer.validated_data["access"],
                "refresh": serializer.validated_data["refresh"],
            }
        )


class RefreshView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = TokenRefreshSerializer(data=request.data)
        try:
            serializer.is_valid(raise_exception=True)
        except TokenError as exc:
            # A revoked or expired refresh token is an authentication failure,
            # not a server error, and this used to surface as a 500. Returned
            # rather than raised because the view carries no authenticators, so
            # DRF would rewrite a raised 401 into a 403 and the frontend proxy
            # would not clear its cookies.
            return Response(
                {"detail": str(exc), "code": "token_not_valid"},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        return Response(serializer.validated_data)


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            token = RefreshToken(serializer.validated_data["refresh"])
            token.blacklist()
        except TokenError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = ProfileUpdateSerializer(
            request.user, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(UserSerializer(request.user).data)


class PasswordChangeView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = PasswordChangeSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)

        user = request.user
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])

        # Django does not invalidate JWTs on a password change, so signing out
        # is explicit. When asked, every refresh token is revoked and the
        # caller re-authenticates straight after to keep its own session.
        if serializer.validated_data["sign_out_everywhere"]:
            sign_out_everywhere(
                user, keep_device=serializer.validated_data.get("keep_device", "")
            )

        return Response(status=status.HTTP_204_NO_CONTENT)


class ResendVerificationView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "resend-verification"

    def post(self, request):
        serializer = ResendVerificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        login = serializer.validated_data.get("login")

        user = None
        if request.user.is_authenticated and not login:
            user = request.user
        elif login:
            user = (
                User.objects.filter(
                    Q(username__iexact=login) | Q(email__iexact=login)
                )
                .order_by("id")
                .first()
            )

        if user is not None and not is_email_verified(user):
            try:
                send_verification_email(request, user, signup=False)
            except EMAIL_TRANSPORT_ERRORS:
                # Deliberately still answers 200. Mail is only sent when the
                # account exists and is unverified, so surfacing the failure
                # here would tell an anonymous caller which addresses are real.
                logger.exception("Verification email resend failed")

        return Response(
            {
                "detail": (
                    "If an unverified account exists, a verification email has been sent."
                )
            }
        )


class VerifyEmailView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, key):
        confirmation = EmailConfirmationHMAC.from_key(key)
        redirect_base = settings.FRONTEND_APP_URL.rstrip("/")

        if confirmation is None:
            return HttpResponseRedirect(f"{redirect_base}/login?verified=invalid")

        confirmation.confirm(request)
        return HttpResponseRedirect(f"{redirect_base}/login?verified=success")


class GoogleLoginView(APIView):
    """Signs in with Google, returning the same pair as /auth/login/.

    Two ways in, one verification. Our own button sends people to Google and
    our callback redeems the authorization code here; an ID token minted in the
    browser is still accepted. Either way the token is verified server-side and
    nothing the page claims about who the user is, is trusted.
    """

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "social-login"

    def post(self, request):
        serializer = GoogleLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        credential = serializer.validated_data.get("credential")
        if not credential:
            try:
                credential = exchange_google_code(
                    serializer.validated_data["code"],
                    serializer.validated_data["code_verifier"],
                )
            except GoogleCodeExchangeError:
                # Why it failed is either Google's business or our own
                # misconfiguration, and it is logged where it happened.
                return Response(
                    {"detail": "Could not complete that Google sign-in. Try again."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        try:
            claims = resolve_google_identity(request, credential)
        except Exception:
            # Anything the provider rejects is the same answer to the caller:
            # signature, issuer, audience and expiry are not their business.
            return Response(
                {"detail": "Could not verify that Google sign-in. Try again."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        uid = claims.get("sub")
        email = (claims.get("email") or "").strip()
        if not uid or not email:
            return Response(
                {"detail": "Google did not return an email address for that account."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Linking by address is only safe while Google vouches for it.
        if claims.get("email_verified") is not True:
            return Response(
                {"detail": "Verify your email address with Google, then try again."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            user = find_user_for_google(uid, email)
            if user is None:
                user = create_user_for_google(
                    email, claims.get("given_name"), claims.get("family_name")
                )
            elif not user.is_active:
                return Response(
                    {"detail": "This account is not active."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            link_google_account(user, uid, email, claims)

        return Response(issue_auth_tokens(user))


class PasswordResetView(APIView):
    """Starts a reset. Answers identically whether or not the account exists."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "password-reset"

    def post(self, request):
        serializer = PasswordResetSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]

        try:
            send_password_reset(request, email, users_for_password_reset(email))
        except EMAIL_TRANSPORT_ERRORS:
            # Both branches of send_password_reset send mail, so a transport
            # failure looks the same whether or not the account exists. The
            # address is left out of the log: it is the one thing worth not
            # writing down.
            logger.exception("Password reset email failed")
            return Response(
                {"detail": MAIL_UNAVAILABLE_DETAIL},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {"detail": "If that address has an account, a reset link is on its way."}
        )


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "password-reset-confirm"

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        reset_user_password(
            serializer.reset_user, serializer.validated_data["new_password"]
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class AccountDeletionView(APIView):
    """Ask for the account to be deleted, see the state of that, or change your mind.

    Nothing is destroyed here. The request schedules the work and the window
    starts; the worker does it once the window closes.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        pending = pending_request_for(request.user)
        return Response(
            {
                "pending": bool(pending),
                "scheduled_for": pending.scheduled_for if pending else None,
                "impact": deletion_impact(request.user),
            }
        )

    def post(self, request):
        serializer = AccountDeletionRequestSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)

        deletion, _ = AccountDeletionRequest.objects.update_or_create(
            user=request.user,
            defaults={
                "status": AccountDeletionRequest.Status.PENDING,
                "scheduled_for": default_deletion_schedule(),
                "started_at": None,
                "attempts": 0,
                "error": "",
            },
        )
        # Every other device signed in to this account loses its session now,
        # rather than going on using an account that is on its way out. That
        # blacklists this browser's refresh token too, so it is handed a fresh
        # pair — the person has to stay signed in to be able to change their
        # mind, which is the whole point of the window.
        revoke_sessions(request.user)
        tokens = issue_auth_tokens(request.user)
        return Response(
            {
                "pending": True,
                "scheduled_for": deletion.scheduled_for,
                **tokens,
            },
            status=status.HTTP_202_ACCEPTED,
        )

    def delete(self, request):
        AccountDeletionRequest.objects.filter(
            user=request.user, status=AccountDeletionRequest.Status.PENDING
        ).delete()
        return Response({"pending": False, "scheduled_for": None})


class AccountExportView(APIView):
    """Start an archive, or find out whether the last one is ready."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        export = AccountExport.objects.filter(user=request.user).first()
        if export is None:
            return Response({"status": None})
        return Response(
            {
                "id": str(export.id),
                "status": export.status,
                "size_bytes": export.size_bytes,
                "expires_at": export.expires_at,
                "created_at": export.created_at,
            }
        )

    def post(self, request):
        # One at a time. A second archive of the same account is the same
        # archive, and building it twice is gigabytes of work for nothing.
        existing = AccountExport.objects.filter(
            user=request.user,
            status__in=(AccountExport.Status.PENDING, AccountExport.Status.PROCESSING),
        ).first()
        if existing is not None:
            return Response({"id": str(existing.id), "status": existing.status})

        export = AccountExport.objects.create(user=request.user)
        return Response(
            {"id": str(export.id), "status": export.status},
            status=status.HTTP_202_ACCEPTED,
        )


class AccountExportDownloadView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, export_id):
        export = generics.get_object_or_404(
            AccountExport.objects.filter(
                user=request.user, status=AccountExport.Status.READY
            ),
            id=export_id,
        )
        if export.expires_at <= timezone.now():
            raise NotFound("That export has expired.")
        return FileResponse(
            export.file.open("rb"),
            as_attachment=True,
            filename=f"trippy-export-{export.id}.zip",
        )


class LegalView(APIView):
    """What this account still owes, and the way to settle it.

    Reachable from inside the acceptance gate, which is the point: it is how
    somebody who is blocked stops being blocked.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(acceptance_state(request.user))

    def post(self, request):
        serializer = LegalAcceptanceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        record_acceptance(
            request.user,
            serializer.validated_data["documents"],
            LegalAcceptance.Source.UPDATE,
        )
        return Response(acceptance_state(request.user))
