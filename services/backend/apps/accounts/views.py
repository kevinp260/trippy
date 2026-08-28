from django.conf import settings
from django.contrib.auth import get_user_model
from django.http import HttpResponseRedirect
from django.db.models import Q
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from allauth.account.models import EmailConfirmationHMAC
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from .authentication import EmailOrUsernameTokenSerializer
from .serializers import (
    LogoutSerializer,
    PasswordChangeSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    ResendVerificationSerializer,
    UserSerializer,
)
from .services import issue_auth_tokens, is_email_verified, send_verification_email


User = get_user_model()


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
        user = serializer.save()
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
        serializer.is_valid(raise_exception=True)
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

        # Django does not invalidate JWTs on a password change, so revoke every
        # outstanding refresh token. The caller re-authenticates straight after
        # to keep the current session alive.
        for outstanding in OutstandingToken.objects.filter(user=user):
            BlacklistedToken.objects.get_or_create(token=outstanding)

        return Response(status=status.HTTP_204_NO_CONTENT)


class ResendVerificationView(APIView):
    permission_classes = [AllowAny]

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
            send_verification_email(request, user, signup=False)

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
