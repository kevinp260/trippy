"""The record of agreement, and what happens without one.

The gate these exercise is the one thing in the app that can lock somebody out
of every screen, so the cases that matter are the ones where it must *not*
fire: an ordinary signed-in account, an account on its way out, and an account
that is behind only on a document it was never asked to agree to.
"""

import pytest
from allauth.account.models import EmailAddress
from django.contrib.auth import get_user_model
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from .legal import (
    accepted_versions,
    acceptance_state,
    blocking_document,
    record_acceptance,
)
from .models import AccountDeletionRequest, LegalAcceptance


User = get_user_model()

# A second edition of both documents, for the tests about a version changing.
NEXT_VERSION = {
    "terms": {
        "label": "Terms of Service",
        "version": "2099-01-01",
        "path": "/terms",
        "blocking": True,
    },
    "privacy": {
        "label": "Privacy Policy",
        "version": "2099-01-01",
        "path": "/privacy",
        "blocking": False,
    },
}


@pytest.fixture
def traveler(db):
    user = User.objects.create_user(
        username="traveler", email="traveler@example.com", password="TriplinePass123!"
    )
    EmailAddress.objects.update_or_create(
        user=user, email=user.email, defaults={"verified": True, "primary": True}
    )
    return user


def sign_in(user):
    """A real bearer token, not `force_authenticate`.

    The gate is part of authenticating, and `force_authenticate` skips the
    authenticators outright — a client built that way sails through every check
    in this file and the tests pass while the feature does nothing.
    """
    client = APIClient()
    client.credentials(
        HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(user).access_token}"
    )
    return client


def forget_acceptances(user):
    """Undo the suite-wide fixture, to get back the account the gate is for."""
    LegalAcceptance.objects.filter(user=user).delete()


def test_registration_records_agreement_to_both_documents(db):
    response = APIClient().post(
        "/api/v1/auth/register/",
        {
            "username": "newcomer",
            "email": "newcomer@example.com",
            "password": "TriplinePass123!",
            "accept_terms": True,
        },
        format="json",
    )

    assert response.status_code == 201, response.data
    user = User.objects.get(username="newcomer")
    assert accepted_versions(user) == {"terms", "privacy"}
    assert set(
        LegalAcceptance.objects.filter(user=user).values_list("source", flat=True)
    ) == {LegalAcceptance.Source.REGISTRATION}


def test_registration_without_the_tick_creates_nothing(db):
    response = APIClient().post(
        "/api/v1/auth/register/",
        {
            "username": "hasty",
            "email": "hasty@example.com",
            "password": "TriplinePass123!",
            "accept_terms": False,
        },
        format="json",
    )

    assert response.status_code == 400
    assert "accept_terms" in response.data["errors"]
    assert not User.objects.filter(username="hasty").exists()


def test_the_field_is_required_rather_than_defaulted(db):
    """An omitted field must not read as agreement.

    This is the case the whole feature exists for: a caller that never mentions
    the Terms is exactly the account nobody can show agreement for.
    """
    response = APIClient().post(
        "/api/v1/auth/register/",
        {
            "username": "silent",
            "email": "silent@example.com",
            "password": "TriplinePass123!",
        },
        format="json",
    )

    assert response.status_code == 400
    assert not User.objects.filter(username="silent").exists()


def test_a_signed_in_account_that_has_accepted_is_not_gated(traveler):
    assert sign_in(traveler).get("/api/v1/trips/").status_code == 200


def test_an_account_that_never_accepted_is_refused_everywhere_but_the_allowlist(traveler):
    forget_acceptances(traveler)
    client = sign_in(traveler)

    refused = client.get("/api/v1/trips/")
    assert refused.status_code == 403
    assert refused.json()["code"] == "legal_acceptance_required"
    assert refused.json()["document"]["document"] == "terms"

    # Enough to find out what is being asked, settle it, or leave.
    assert client.get("/api/v1/auth/me/").status_code == 200
    assert client.get("/api/v1/auth/account/legal/").status_code == 200
    assert client.get("/api/v1/auth/account/deletion/").status_code == 200


def test_accepting_lifts_the_gate(traveler):
    forget_acceptances(traveler)
    client = sign_in(traveler)

    response = client.post(
        "/api/v1/auth/account/legal/", {"documents": ["terms", "privacy"]}, format="json"
    )
    assert response.status_code == 200
    assert response.json()["blocking"] is None
    assert response.json()["outstanding"] == []

    assert client.get("/api/v1/trips/").status_code == 200


def test_the_client_cannot_choose_which_version_it_accepted(traveler):
    """The version is stamped by the server, never taken from the request."""
    forget_acceptances(traveler)
    client = sign_in(traveler)

    client.post(
        "/api/v1/auth/account/legal/",
        {"documents": ["terms"], "version": "1066-10-14"},
        format="json",
    )

    accepted = LegalAcceptance.objects.get(user=traveler, document="terms")
    assert accepted.version == "2026-09-07"


def test_accepting_twice_is_the_same_acceptance(traveler):
    forget_acceptances(traveler)
    client = sign_in(traveler)

    for _ in range(3):
        client.post("/api/v1/auth/account/legal/", {"documents": ["terms"]}, format="json")

    assert LegalAcceptance.objects.filter(user=traveler, document="terms").count() == 1


@override_settings(LEGAL_DOCUMENTS=NEXT_VERSION)
def test_a_new_edition_of_the_terms_asks_again(traveler):
    """The acceptance on file is for the old wording, so it does not count."""
    assert LegalAcceptance.objects.filter(user=traveler, document="terms").exists()

    outstanding = blocking_document(traveler)
    assert outstanding is not None
    assert outstanding["version"] == "2099-01-01"
    # An earlier edition was agreed to, so the screen says "changed" rather
    # than showing it to them as if for the first time.
    assert outstanding["seen_before"] is True
    assert sign_in(traveler).get("/api/v1/trips/").status_code == 403


@override_settings(LEGAL_DOCUMENTS=NEXT_VERSION)
def test_the_old_acceptance_is_kept_alongside_the_new_one(traveler):
    sign_in(traveler).post(
        "/api/v1/auth/account/legal/", {"documents": ["terms"]}, format="json"
    )

    versions = set(
        LegalAcceptance.objects.filter(user=traveler, document="terms").values_list(
            "version", flat=True
        )
    )
    assert versions == {"2026-09-07", "2099-01-01"}


@override_settings(
    LEGAL_DOCUMENTS={
        "terms": NEXT_VERSION["terms"] | {"version": "2026-09-07"},
        "privacy": NEXT_VERSION["privacy"],
    }
)
def test_a_new_privacy_policy_is_told_rather_than_enforced(traveler):
    """It is a notice, not a contract. It appears, and nothing stops."""
    state = acceptance_state(traveler)
    assert [doc["document"] for doc in state["outstanding"]] == ["privacy"]
    assert state["blocking"] is None

    assert sign_in(traveler).get("/api/v1/trips/").status_code == 200


@override_settings(
    LEGAL_DOCUMENTS={
        "terms": NEXT_VERSION["terms"],
        "privacy": NEXT_VERSION["privacy"],
    }
)
def test_two_documents_sharing_a_version_are_counted_separately(traveler):
    """Pinned so both documents carry the same version string.

    That is where a filter matching documents and versions independently would
    quietly pass one document off as the other. The real versions drift apart
    whenever one document is edited and the other is not, so the case has to be
    set up rather than relied on.
    """
    forget_acceptances(traveler)
    record_acceptance(traveler, ["privacy"], LegalAcceptance.Source.UPDATE)

    assert accepted_versions(traveler) == {"privacy"}
    outstanding = blocking_document(traveler)
    assert outstanding["document"] == "terms"
    assert outstanding["seen_before"] is False


def test_an_account_on_its_way_out_is_not_asked_to_agree_to_anything(traveler):
    """Deletion wins. Agreeing to a new contract is never the price of leaving."""
    forget_acceptances(traveler)
    AccountDeletionRequest.objects.create(
        user=traveler, scheduled_for=timezone.now() + timezone.timedelta(days=30)
    )
    client = sign_in(traveler)

    refused = client.get("/api/v1/trips/")
    assert refused.json()["code"] == "account_scheduled_for_deletion"

    # And the ways out stay open.
    assert client.get("/api/v1/auth/account/export/").status_code == 200
    assert client.delete("/api/v1/auth/account/deletion/").status_code == 200


def test_the_profile_carries_what_is_outstanding(traveler):
    forget_acceptances(traveler)
    body = sign_in(traveler).get("/api/v1/auth/me/").json()

    assert body["legal"]["blocking"]["document"] == "terms"
    assert {doc["document"] for doc in body["legal"]["outstanding"]} == {
        "terms",
        "privacy",
    }


def test_deleting_an_account_takes_its_record_of_agreement_with_it(traveler):
    user_id = traveler.pk
    traveler.delete()

    assert not LegalAcceptance.objects.filter(user_id=user_id).exists()
