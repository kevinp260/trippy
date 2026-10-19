from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.common.models import UUIDTimeStampedModel


def storage_plan_choices():
    return [(key, plan["label"]) for key, plan in settings.STORAGE_PLANS.items()]


class UserPlan(UUIDTimeStampedModel):
    """What a person is entitled to, and eventually what they pay for.

    A separate model rather than a field on Trip for two reasons. The project
    uses Django's stock `auth.User`, so there is nowhere on the user to put it;
    and this is where billing will land — a customer id, a period end, a
    cancellation date — none of which belong on a trip.

    A user without a row here is on the default plan. That keeps every existing
    account working without a backfill, and means deleting a row is a safe way
    to reset someone rather than a way to break them.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="storage_plan",
    )
    plan = models.CharField(
        max_length=32,
        choices=storage_plan_choices,
        default=settings.DEFAULT_STORAGE_PLAN,
    )
    per_trip_override_bytes = models.PositiveBigIntegerField(
        blank=True,
        null=True,
        help_text=(
            "Overrides the plan's per-trip allowance for every trip this user "
            "owns. Leave empty to use the plan."
        ),
    )
    account_override_bytes = models.PositiveBigIntegerField(
        blank=True,
        null=True,
        help_text=(
            "Overrides the plan's total allowance across all trips this user "
            "owns. Leave empty to use the plan."
        ),
    )
    note = models.TextField(
        blank=True,
        help_text="Why this plan was assigned. For your own reference.",
    )

    class Meta:
        ordering = ("-created_at",)

    def __str__(self) -> str:
        return f"{self.user} - {self.plan}"


def default_deletion_schedule():
    return timezone.now() + timedelta(days=settings.ACCOUNT_DELETION_WINDOW_DAYS)


def default_export_expiry():
    return timezone.now() + timedelta(days=settings.ACCOUNT_EXPORT_TTL_DAYS)


class AccountDeletionRequest(UUIDTimeStampedModel):
    """A standing intention to delete an account, and the window before it happens.

    Deletion is the one action here that cannot be undone, so it is scheduled
    rather than performed. Until `scheduled_for` passes, nothing has been
    destroyed and cancelling is a row delete.

    One per user: asking twice is the same request, not a second one.
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        PROCESSING = "processing", "Processing"
        COMPLETED = "completed", "Completed"
        FAILED = "failed", "Failed"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="deletion_request",
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
    )
    scheduled_for = models.DateTimeField(default=default_deletion_schedule)
    started_at = models.DateTimeField(blank=True, null=True)
    attempts = models.PositiveSmallIntegerField(default=0)
    error = models.TextField(blank=True)

    class Meta:
        ordering = ("scheduled_for",)
        indexes = [
            models.Index(
                fields=("status", "scheduled_for"),
                name="accounts_deletion_due_idx",
            )
        ]

    def __str__(self) -> str:
        return f"{self.user} - {self.status}"


class AccountExport(UUIDTimeStampedModel):
    """Everything a person can take with them, built once and handed over.

    Assembled by the worker rather than served inline: a full archive includes
    every photo, which is gigabytes on a paid plan and not something a request
    can hold open.
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        PROCESSING = "processing", "Processing"
        READY = "ready", "Ready"
        FAILED = "failed", "Failed"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="account_exports",
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
    )
    file = models.FileField(upload_to="exports/", max_length=255, blank=True)
    size_bytes = models.PositiveBigIntegerField(default=0)
    expires_at = models.DateTimeField(default=default_export_expiry)
    started_at = models.DateTimeField(blank=True, null=True)
    attempts = models.PositiveSmallIntegerField(default=0)
    error = models.TextField(blank=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = [
            models.Index(fields=("status", "created_at"), name="accounts_export_q_idx")
        ]

    def __str__(self) -> str:
        return f"Export for {self.user} - {self.status}"


class PendingStorageObject(UUIDTimeStampedModel):
    """A stored file whose database row has gone but whose bytes have not.

    Deliberately has no foreign key to anything. It records work that must
    outlive the asset, the trip and the account it belonged to — a row pointing
    at the user would be cascaded away by the very deletion it exists to
    finish.

    Deleting a key that is already absent is a no-op, so retrying is safe by
    construction and the worker never has to know whether it got there before.
    """

    storage_key = models.CharField(max_length=512)
    attempts = models.PositiveSmallIntegerField(default=0)
    started_at = models.DateTimeField(blank=True, null=True)
    last_error = models.TextField(blank=True)

    class Meta:
        ordering = ("created_at",)
        indexes = [
            models.Index(fields=("started_at",), name="accounts_storage_swp_idx")
        ]

    def __str__(self) -> str:
        return self.storage_key


class LegalAcceptance(UUIDTimeStampedModel):
    """One person agreeing to one version of one document, on one date.

    A log rather than a pair of columns on the user. Two columns would answer
    "what are they on now", which is all the app needs; a log also answers "what
    did they agree to, and when", which is the question that gets asked when
    somebody disputes a term. Keeping the superseded rows costs almost nothing —
    a handful per account for the life of the account.

    It cascades with the user, so an erased account takes its record of
    agreement with it. That is the right way round: the proof exists to defend a
    relationship, and there is no relationship left to defend.
    """

    class Document(models.TextChoices):
        TERMS = "terms", "Terms of Service"
        PRIVACY = "privacy", "Privacy Policy"

    class Source(models.TextChoices):
        REGISTRATION = "registration", "Registration"
        GOOGLE = "google", "Google sign-in"
        UPDATE = "update", "Accepted an update"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="legal_acceptances",
    )
    document = models.CharField(max_length=16, choices=Document.choices)
    version = models.CharField(max_length=32)
    source = models.CharField(max_length=16, choices=Source.choices)
    accepted_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ("-accepted_at",)
        constraints = [
            # Accepting the same version twice is the same acceptance, not a
            # second one, so a double submit is a no-op rather than a duplicate.
            models.UniqueConstraint(
                fields=("user", "document", "version"),
                name="accounts_legal_once_per_version",
            )
        ]
        indexes = [
            models.Index(
                fields=("user", "document", "version"),
                name="accounts_legal_lookup_idx",
            )
        ]

    def __str__(self) -> str:
        return f"{self.user} accepted {self.document} {self.version}"


class SessionCutoff(UUIDTimeStampedModel):
    """When this account last signed out everywhere.

    Revoking refresh tokens ends a session only once its access token runs
    out, which can be up to `ACCESS_TOKEN_LIFETIME` later. Access tokens are
    checked by signature alone, so the authenticator also compares each one's
    issue time with this and refuses anything older: the other devices are
    signed out on their next request, not fifteen minutes later.

    One row per account that has ever signed out everywhere; no row means no
    cutoff, so nothing needs backfilling.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="session_cutoff",
    )
    # Whole seconds, because a token's `iat` is whole seconds: the browser that
    # signs straight back in, within the same second, must not be refused.
    signed_out_at = models.DateTimeField()

    def __str__(self) -> str:
        return f"{self.user} signed out everywhere at {self.signed_out_at:%Y-%m-%d %H:%M:%S}"
