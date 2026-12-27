import os
from datetime import timedelta
from pathlib import Path

from config.storage import build_storages


BASE_DIR = Path(__file__).resolve().parents[2]


def env_bool(name: str, default: bool = False) -> bool:
    return os.getenv(name, str(default)).lower() in {"1", "true", "yes", "on"}


def env_list(name: str, default: str = "") -> list[str]:
    value = os.getenv(name, default)
    return [item.strip() for item in value.split(",") if item.strip()]


SECRET_KEY = os.getenv("SECRET_KEY", "replace-me")
DEBUG = env_bool("DEBUG", False)
ALLOWED_HOSTS = env_list("ALLOWED_HOSTS", "localhost,127.0.0.1")
DEFAULT_TIMEZONE = os.getenv("DEFAULT_TIMEZONE", "Europe/Tirane")
DEFAULT_CURRENCY = os.getenv("DEFAULT_CURRENCY", "EUR")
MAX_UPLOAD_SIZE_MB = int(os.getenv("MAX_UPLOAD_SIZE_MB", "20"))
MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024
MAX_MEDIA_UPLOAD_SIZE_MB = int(os.getenv("MAX_MEDIA_UPLOAD_SIZE_MB", "100"))
MAX_MEDIA_UPLOAD_SIZE_BYTES = MAX_MEDIA_UPLOAD_SIZE_MB * 1024 * 1024

# How long a browser may keep a photo or video it has already downloaded.
#
# The bytes behind a media URL never change: the serializer refuses to replace a
# file, and the storage key is the asset's own UUID, so the URL and the content
# are one and the same. Without this every thumbnail was fetched again on every
# visit to a memories page, because the download view said `no-store`.
#
# `private` keeps it out of shared caches; only the viewer's own browser reuses
# it. The period is a week rather than a year because these files include
# tickets and passport copies: long enough that revisiting a trip over a few
# days costs nothing, short enough that a deleted memory does not sit in a
# browser cache indefinitely. Lower it for shared machines.
MEDIA_CACHE_MAX_AGE_SECONDS = int(
    os.getenv("MEDIA_CACHE_MAX_AGE_SECONDS", str(7 * 24 * 60 * 60))
)
if MEDIA_CACHE_MAX_AGE_SECONDS < 0:
    raise ValueError("MEDIA_CACHE_MAX_AGE_SECONDS must not be negative.")
MEDIA_IMAGE_MAX_DIMENSION = int(os.getenv("MEDIA_IMAGE_MAX_DIMENSION", "2560"))
MEDIA_IMAGE_WEBP_QUALITY = int(os.getenv("MEDIA_IMAGE_WEBP_QUALITY", "85"))
MEDIA_IMAGE_WEBP_METHOD = int(os.getenv("MEDIA_IMAGE_WEBP_METHOD", "4"))
MEDIA_PROCESSING_POLL_SECONDS = float(os.getenv("MEDIA_PROCESSING_POLL_SECONDS", "1"))
MEDIA_PROCESSING_STALE_SECONDS = int(os.getenv("MEDIA_PROCESSING_STALE_SECONDS", "900"))
MEDIA_PROCESSING_MAX_ATTEMPTS = int(os.getenv("MEDIA_PROCESSING_MAX_ATTEMPTS", "3"))
if MEDIA_IMAGE_MAX_DIMENSION <= 0:
    raise ValueError("MEDIA_IMAGE_MAX_DIMENSION must be greater than zero.")
if not 1 <= MEDIA_IMAGE_WEBP_QUALITY <= 100:
    raise ValueError("MEDIA_IMAGE_WEBP_QUALITY must be between 1 and 100.")
if not 0 <= MEDIA_IMAGE_WEBP_METHOD <= 6:
    raise ValueError("MEDIA_IMAGE_WEBP_METHOD must be between 0 and 6.")
if MEDIA_PROCESSING_POLL_SECONDS <= 0:
    raise ValueError("MEDIA_PROCESSING_POLL_SECONDS must be greater than zero.")
if MEDIA_PROCESSING_STALE_SECONDS <= 0:
    raise ValueError("MEDIA_PROCESSING_STALE_SECONDS must be greater than zero.")
if MEDIA_PROCESSING_MAX_ATTEMPTS <= 0:
    raise ValueError("MEDIA_PROCESSING_MAX_ATTEMPTS must be greater than zero.")
# Web Push, delivered by kvn-notify (https://github.com/kevinp260/kvn-notify).
# The keypair signs every notification so the push service knows the sender.
# Generate one with `python manage.py notify_vapid_keys`; pairs made by the old
# `generate_vapid_keys` command are the same format and keep working, and
# changing the pair would cut off every browser already subscribed.
#
# Only the public half ever reaches a browser. VAPID_SUBJECT must be a mailto:
# or https: URL the push service can use to contact you about abuse.
VAPID_PUBLIC_KEY = os.getenv("VAPID_PUBLIC_KEY", "")
VAPID_PRIVATE_KEY = os.getenv("VAPID_PRIVATE_KEY", "")
VAPID_SUBJECT = os.getenv("VAPID_SUBJECT", "mailto:hello@trippy.app")

REMINDER_POLL_SECONDS = float(os.getenv("REMINDER_POLL_SECONDS", "30"))
# A reminder this far past due is stale rather than late: a worker that was
# down overnight should not wake anyone about things that already happened.
REMINDER_MAX_LATENESS_SECONDS = int(
    os.getenv("REMINDER_MAX_LATENESS_SECONDS", str(60 * 60))
)
if REMINDER_POLL_SECONDS <= 0:
    raise ValueError("REMINDER_POLL_SECONDS must be greater than zero.")
if REMINDER_MAX_LATENESS_SECONDS <= 0:
    raise ValueError("REMINDER_MAX_LATENESS_SECONDS must be greater than zero.")

# Counts for the owner's Appville town: how much happens in Trippy, never who
# does it (docs/decisions/0043-counts-for-the-owners-town.md). Off while the URL
# or the key is empty. What is counted is described in the Privacy Policy, so a
# new event here means reading docs/legal/README.md first.
APPVILLE = {
    "URL": os.getenv("APPVILLE_URL", ""),
    "KEY": os.getenv("APPVILLE_KEY", ""),
    "TRACK_MODELS": {
        "trips.Trip": "trip_created",
        # The plan, not its timeline items: one stay is a check-in and a
        # check-out, and editing a plan can add more.
        "timeline.TimelinePlan": "plan_added",
        "attachments.MediaAsset": "memory_added",
        "sharing.TripMembership": "trip_joined",
    },
    # A thread in the backend sends, so there is no extra container.
    "SENDER": "thread",
}

KVN_NOTIFY = {
    "VAPID_PUBLIC_KEY": VAPID_PUBLIC_KEY,
    "VAPID_PRIVATE_KEY": VAPID_PRIVATE_KEY,
    "VAPID_SUBJECT": VAPID_SUBJECT,
    # The reminder worker decides *when*; kvn-notify's notify_worker container
    # sends, retrying when a push service has a moment.
    "DISPATCH": "worker",
    # Requests reach Django through the Next.js proxy with the access token in
    # an Authorization header, which DRF's authentication (the "auto" default)
    # already reads, account-state checks included.
    "AUTH": "drf",
    # A push service holds a message for an offline phone this long, then drops
    # it: a reminder that arrives after the flight left is worse than none.
    "PUSH_TTL": REMINDER_MAX_LATENESS_SECONDS,
    # Copies of sent notifications (title, text, link, delivery status) are
    # deleted after this many days. The Privacy Policy states this number.
    "DELIVERY_RETENTION_DAYS": 90,
    # A password change keeps devices unless the person ticks "sign out of
    # other devices" (accounts.services.sign_out_everywhere); a reset always
    # signs out everywhere.
    "REMOVE_DEVICES_ON_PASSWORD_CHANGE": False,
    # Served by the frontend (services/frontend/public/pwa); a path starting
    # with "/" is used as is, on the origin the service worker runs on. The
    # badge is the white symbol Android shows in the status bar.
    "ICON": "/pwa/icon-192.png",
    "BADGE": "/pwa/badge-96.png",
}

# Account deletion is irreversible, so it waits. Nothing is destroyed until the
# window closes, and signing in during it cancels the whole thing.
ACCOUNT_DELETION_WINDOW_DAYS = int(os.getenv("ACCOUNT_DELETION_WINDOW_DAYS", "30"))
ACCOUNT_EXPORT_TTL_DAYS = int(os.getenv("ACCOUNT_EXPORT_TTL_DAYS", "7"))
ACCOUNT_JOB_POLL_SECONDS = float(os.getenv("ACCOUNT_JOB_POLL_SECONDS", "30"))
ACCOUNT_JOB_STALE_SECONDS = int(os.getenv("ACCOUNT_JOB_STALE_SECONDS", str(30 * 60)))
ACCOUNT_JOB_MAX_ATTEMPTS = int(os.getenv("ACCOUNT_JOB_MAX_ATTEMPTS", "5"))
if ACCOUNT_DELETION_WINDOW_DAYS < 0:
    raise ValueError("ACCOUNT_DELETION_WINDOW_DAYS must not be negative.")
if ACCOUNT_EXPORT_TTL_DAYS <= 0:
    raise ValueError("ACCOUNT_EXPORT_TTL_DAYS must be greater than zero.")
if ACCOUNT_JOB_POLL_SECONDS <= 0:
    raise ValueError("ACCOUNT_JOB_POLL_SECONDS must be greater than zero.")
if ACCOUNT_JOB_STALE_SECONDS <= 0:
    raise ValueError("ACCOUNT_JOB_STALE_SECONDS must be greater than zero.")
if ACCOUNT_JOB_MAX_ATTEMPTS <= 0:
    raise ValueError("ACCOUNT_JOB_MAX_ATTEMPTS must be greater than zero.")

# The legal documents and the version of each currently in force.
#
# A constant rather than an environment variable, deliberately. A version
# identifies one exact wording; a deployment that could set it independently of
# the text would be recording that somebody agreed to something nobody can
# produce. It is bumped by hand in the same commit that edits the Markdown in
# services/frontend/content/legal/, which is what `docs/legal/README.md` requires.
#
# `blocking` is the difference between a contract and a notice. Using Trippy is
# conditional on the Terms, so an unaccepted version stops the app until it is
# accepted. A privacy policy is told, not agreed to — asking someone to "accept"
# it would misdescribe what it is, and would also imply a consent that Trippy
# does not rely on. It is shown, and acknowledging it dismisses it.
LEGAL_DOCUMENTS = {
    "terms": {
        "label": "Terms of Service",
        "version": "2026-09-07",
        "path": "/terms",
        "blocking": True,
    },
    "privacy": {
        "label": "Privacy Policy",
        "version": "2026-12-27",
        "path": "/privacy",
        "blocking": False,
    },
}

GIGABYTE = 1024 ** 3

# Storage plans.
#
# Two numbers per plan, and both matter. `per_trip_bytes` is the allowance a
# person sees while filling one trip. `account_bytes` is the ceiling across
# every trip they own, and it is what stops a single subscription holding
# twenty maxed-out trips: without it, starting "Italy part 2" is a free refill.
#
# Prices are recorded here so the admin and any future checkout read the same
# table, but nothing in the code charges anyone yet.
STORAGE_PLANS = {
    "free": {
        "label": "Free",
        "per_trip_bytes": 2 * GIGABYTE,
        "account_bytes": 5 * GIGABYTE,
        "price_monthly_eur": 0,
        "price_yearly_eur": 0,
    },
    "traveller": {
        "label": "Traveller",
        "per_trip_bytes": 25 * GIGABYTE,
        "account_bytes": 100 * GIGABYTE,
        "price_monthly_eur": 399,
        "price_yearly_eur": 3900,
    },
    "archivist": {
        "label": "Archivist",
        "per_trip_bytes": 100 * GIGABYTE,
        "account_bytes": 400 * GIGABYTE,
        "price_monthly_eur": 999,
        "price_yearly_eur": 9900,
    },
}
DEFAULT_STORAGE_PLAN = os.getenv("DEFAULT_STORAGE_PLAN", "free")
if DEFAULT_STORAGE_PLAN not in STORAGE_PLANS:
    raise ValueError("DEFAULT_STORAGE_PLAN must name a plan in STORAGE_PLANS.")

FRONTEND_APP_URL = os.getenv("NEXT_PUBLIC_APP_URL", "http://localhost:3000")
REQUIRE_VERIFIED_EMAIL = env_bool("REQUIRE_VERIFIED_EMAIL", False)
# Must match NEXT_PUBLIC_GOOGLE_CLIENT_ID: the browser mints the ID token with it
# and allauth verifies it as the token's audience.
GOOGLE_OAUTH_CLIENT_ID = os.getenv("GOOGLE_OAUTH_CLIENT_ID", "")
GOOGLE_OAUTH_CLIENT_SECRET = os.getenv("GOOGLE_OAUTH_CLIENT_SECRET", "")
# Sent again when redeeming the code, and Google checks it matches the one the
# code was issued for. Derived from the app URL so the two ends cannot drift:
# a mismatch is a redirect_uri_mismatch at exchange time, not a bad login.
# Must also be registered under Authorized redirect URIs in the Google console.
GOOGLE_OAUTH_REDIRECT_URI = os.getenv(
    "GOOGLE_OAUTH_REDIRECT_URI",
    f"{FRONTEND_APP_URL.rstrip('/')}/api/auth/google/callback",
)
WEATHER_PROVIDER_URL = os.getenv("WEATHER_PROVIDER_URL", "")
WEATHER_ATTRIBUTION_URL = os.getenv("WEATHER_ATTRIBUTION_URL", "")
WEATHER_CACHE_SECONDS = int(os.getenv("WEATHER_CACHE_SECONDS", "1800"))

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.sites",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    "allauth",
    "allauth.account",
    "allauth.socialaccount",
    "allauth.socialaccount.providers.google",
    "storages",
    "apps.common",
    "apps.accounts",
    "apps.trips",
    "apps.timeline",
    "apps.attachments",
    "apps.notifications",
    "apps.sharing",
    "kvn_notify",
    "appville",
]

MIDDLEWARE = [
    # First, so that it times the whole request.
    "appville.middleware.AppvilleMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "allauth.account.middleware.AccountMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    }
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.getenv("POSTGRES_DB", "trippy_dev"),
        "USER": os.getenv("POSTGRES_USER", "trippy_dev_user"),
        "PASSWORD": os.getenv("POSTGRES_PASSWORD", "replace-me"),
        "HOST": os.getenv("POSTGRES_HOST", "db"),
        "PORT": os.getenv("POSTGRES_PORT", "5432"),
    }
}

REDIS_URL = os.getenv("REDIS_URL", "")
CACHES = {
    "default": (
        {
            "BACKEND": "django_redis.cache.RedisCache",
            "LOCATION": REDIS_URL,
            "OPTIONS": {"CLIENT_CLASS": "django_redis.client.DefaultClient"},
        }
        if REDIS_URL
        else {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "trippy-default",
        }
    )
}

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.CommonPasswordValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.NumericPasswordValidator",
    },
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
STATIC_ROOT = os.getenv("STATIC_ROOT", str(BASE_DIR / "staticfiles"))

MEDIA_URL = "/media/"
MEDIA_ROOT = os.getenv("MEDIA_ROOT", str(BASE_DIR / "media"))
USE_S3_STORAGE = env_bool("USE_S3_STORAGE", False)
STORAGES = build_storages(
    use_s3=USE_S3_STORAGE,
    media_root=MEDIA_ROOT,
    media_url=MEDIA_URL,
)

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
SITE_ID = int(os.getenv("SITE_ID", "1"))

CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS")
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS")
AUTHENTICATION_BACKENDS = [
    "django.contrib.auth.backends.ModelBackend",
    "allauth.account.auth_backends.AuthenticationBackend",
]

ACCOUNT_LOGIN_METHODS = {"username", "email"}
ACCOUNT_SIGNUP_FIELDS = ["email*", "username*", "password1*", "password2*"]
ACCOUNT_EMAIL_VERIFICATION = "mandatory" if REQUIRE_VERIFIED_EMAIL else "optional"
ACCOUNT_CONFIRM_EMAIL_ON_GET = True
ACCOUNT_LOGIN_ON_EMAIL_CONFIRMATION = False
ACCOUNT_UNIQUE_EMAIL = True
ACCOUNT_DEFAULT_HTTP_PROTOCOL = "https" if not DEBUG else "http"
ACCOUNT_ADAPTER = "apps.accounts.adapters.TrippyAccountAdapter"
# Without this allauth prefixes every subject with "[{site.name}] ", and the
# Site row is still Django's default. The subject templates carry the wording.
ACCOUNT_EMAIL_SUBJECT_PREFIX = ""

# Credentials come from the environment rather than a SocialApp row, which
# allauth blends into the same lookup. That keeps secrets out of the database
# and means no Site association to maintain.
SOCIALACCOUNT_PROVIDERS = {
    "google": {
        "APP": {
            "client_id": GOOGLE_OAUTH_CLIENT_ID,
            "secret": GOOGLE_OAUTH_CLIENT_SECRET,
            "key": "",
        },
    },
}

EMAIL_BACKEND = os.getenv(
    "EMAIL_BACKEND",
    "django.core.mail.backends.console.EmailBackend",
)
DEFAULT_FROM_EMAIL = os.getenv("DEFAULT_FROM_EMAIL", "noreply@trippy.local")
SERVER_EMAIL = os.getenv("SERVER_EMAIL", DEFAULT_FROM_EMAIL)
EMAIL_HOST = os.getenv("EMAIL_HOST", "")
EMAIL_PORT = int(os.getenv("EMAIL_PORT", "25"))
EMAIL_HOST_USER = os.getenv("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.getenv("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = env_bool("EMAIL_USE_TLS", False)
EMAIL_USE_SSL = env_bool("EMAIL_USE_SSL", False)
EMAIL_TIMEOUT = int(os.getenv("EMAIL_TIMEOUT", "10"))

# Django's default configuration only attaches a console handler while DEBUG is
# on, so application warnings and handled exceptions vanish in production, which
# is exactly where they are needed. Everything goes to stdout for the container
# log to collect.
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "standard": {
            "format": "{asctime} {levelname} {name} {message}",
            "style": "{",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "standard",
        },
    },
    "root": {
        "handlers": ["console"],
        "level": os.getenv("LOG_LEVEL", "INFO"),
    },
    "loggers": {
        # Unhandled 500s, which Django otherwise only mails to ADMINS.
        "django.request": {
            "handlers": ["console"],
            "level": "ERROR",
            "propagate": False,
        },
    },
}

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "apps.accounts.authentication.AccountStateJWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
        "apps.accounts.permissions.HasVerifiedEmailOrVerificationDisabled",
    ],
    "DEFAULT_PAGINATION_CLASS": "apps.common.pagination.StandardResultsSetPagination",
    "PAGE_SIZE": 20,
    "EXCEPTION_HANDLER": "apps.common.exceptions.custom_exception_handler",
    "DEFAULT_THROTTLE_CLASSES": ["rest_framework.throttling.ScopedRateThrottle"],
    "DEFAULT_THROTTLE_RATES": {
        # These two send mail to an address the caller chose, so they are rate
        # limited per IP. The provider's daily quota is finite.
        "password-reset": os.getenv("THROTTLE_PASSWORD_RESET", "5/hour"),
        "resend-verification": os.getenv("THROTTLE_RESEND_VERIFICATION", "5/hour"),
        # Completing a reset sends nothing, and someone who fumbles a new
        # password twice must not be locked out of the link they were sent.
        "password-reset-confirm": os.getenv("THROTTLE_PASSWORD_RESET_CONFIRM", "20/hour"),
        "social-login": os.getenv("THROTTLE_SOCIAL_LOGIN", "20/hour"),
    },
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=30),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
}
