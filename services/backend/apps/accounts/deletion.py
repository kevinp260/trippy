"""Working out what deleting an account would cost, and then doing it."""

from django.db import models, transaction
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)

from apps.attachments.models import MediaAsset
from apps.sharing.models import TripMembership
from apps.trips.models import Place, Trip

from .models import AccountDeletionRequest
from .transfer import places_referenced_by, successor_for, transfer_trip


def revoke_sessions(user) -> None:
    """End every session the account has, now.

    Django does not invalidate JWTs on its own. Blacklisting the refresh
    tokens stops new access tokens being issued; the cutoff makes the
    authenticator refuse the access tokens already out there, which would
    otherwise keep working until they expire. A caller that wants to stay
    signed in is issued fresh tokens afterwards, which the cutoff allows.
    """
    from django.utils import timezone

    from .models import SessionCutoff

    for outstanding in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=outstanding)
    SessionCutoff.objects.update_or_create(
        user=user, defaults={"signed_out_at": timezone.now().replace(microsecond=0)}
    )


def deletion_impact(user) -> dict:
    """What will happen, named trip by trip, before anything is agreed to.

    Two lists, because they are two different outcomes and a summary that
    blurred them would be the one thing a person must not misread.
    """
    transferred = []
    deleted = []

    for trip in Trip.objects.filter(owner=user).order_by("title"):
        successor = successor_for(trip)
        entry = {"id": str(trip.id), "title": trip.title}
        if successor is not None:
            transferred.append({**entry, "successor": successor.username})
        else:
            reader_count = TripMembership.objects.filter(trip=trip).count()
            deleted.append({**entry, "shared_with": reader_count})

    media = MediaAsset.objects.filter(trip__owner=user)
    # Photos added to other people's shared trips. They stay, so they are
    # counted separately rather than folded into the number above — one of these
    # figures is what goes and the other is what does not.
    contributed = MediaAsset.objects.filter(owner=user).exclude(trip__owner=user)
    return {
        "trips_transferred": transferred,
        "trips_deleted": deleted,
        "memberships": TripMembership.objects.filter(user=user).count(),
        "media_count": media.count(),
        "media_bytes": sum(media.values_list("size_bytes", flat=True)),
        "media_kept_on_shared_trips": contributed.count(),
    }


@transaction.atomic
def delete_account(user) -> None:
    """Delete the account, transferring what should survive it.

    Only database state is committed here. Every stored file is queued by the
    `post_delete` receivers as the cascade runs, and removed afterwards by the
    sweeper — the row deletions must not wait on object storage, and object
    storage must not be left holding files if this rolls back.
    """
    for trip in Trip.objects.filter(owner=user).select_related("owner"):
        successor = successor_for(trip)
        if successor is not None:
            transfer_trip(trip, successor)

    # Whatever is still owned here had no editor to inherit it.
    Trip.objects.filter(owner=user).delete()

    # Media this account added to trips it does not own.
    #
    # `MediaAsset.owner` cascades from the user, so without this the cascade
    # reaches into other people's shared trips and deletes the photos this
    # account contributed to them. Terms section 7 and Privacy Policy 10.2 both
    # say that content stays with the trip — a shared trip belongs to the people
    # collaborating on it rather than to any one of them — and until now only
    # trips this account *owned* were handled.
    #
    # Custody passes to whoever owns the trip, which is also where the storage
    # already counts: allowances are summed by `trip__owner`, never by uploader.
    # `uploaded_by` is deliberately not touched here; it goes to NULL with the
    # account, which is the attribution removal 10.3 promises.
    MediaAsset.objects.filter(owner=user).exclude(trip__owner=user).update(
        owner=models.Subquery(
            Trip.objects.filter(pk=models.OuterRef("trip_id")).values("owner_id")[:1]
        )
    )

    # Places that no surviving trip references. Anything a transferred trip
    # still needs was moved by `transfer_places` and is no longer owned here.
    Place.objects.filter(owner=user).delete()

    revoke_sessions(user)
    user.delete()


def pending_request_for(user):
    """The user's live deletion request, or None."""
    request = getattr(user, "deletion_request", None)
    if request is None:
        return None
    return request if request.status == AccountDeletionRequest.Status.PENDING else None


def orphaned_places_for(user):
    """Places that would be deleted, for tests and for the impact summary."""
    kept = set()
    for trip in Trip.objects.filter(owner=user):
        if successor_for(trip) is not None:
            kept.update(places_referenced_by(trip).values_list("id", flat=True))
    return Place.objects.filter(owner=user).exclude(id__in=kept)
