from django.urls import path

from .views import (
    AccountDeletionView,
    AccountExportDownloadView,
    AccountExportView,
    GoogleLoginView,
    LegalView,
    LoginView,
    LogoutView,
    MeView,
    PasswordChangeView,
    PasswordResetConfirmView,
    PasswordResetView,
    RefreshView,
    RegisterView,
    ResendVerificationView,
    VerifyEmailView,
)

urlpatterns = [
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("google/", GoogleLoginView.as_view(), name="auth-google"),
    path("refresh/", RefreshView.as_view(), name="auth-refresh"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("me/", MeView.as_view(), name="auth-me"),
    path("password/", PasswordChangeView.as_view(), name="auth-password"),
    path(
        "password/reset/",
        PasswordResetView.as_view(),
        name="auth-password-reset",
    ),
    path(
        "password/reset/confirm/",
        PasswordResetConfirmView.as_view(),
        name="auth-password-reset-confirm",
    ),
    path(
        "resend-verification/",
        ResendVerificationView.as_view(),
        name="auth-resend-verification",
    ),
    path("verify-email/<str:key>/", VerifyEmailView.as_view(), name="auth-verify-email"),
    path("account/legal/", LegalView.as_view(), name="account-legal"),
    path("account/deletion/", AccountDeletionView.as_view(), name="account-deletion"),
    path("account/export/", AccountExportView.as_view(), name="account-export"),
    path(
        "account/export/<uuid:export_id>/download/",
        AccountExportDownloadView.as_view(),
        name="account-export-download",
    ),
]
