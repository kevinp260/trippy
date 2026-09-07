"""What each person has agreed to, and what they still owe.

The versions themselves live in `settings.LEGAL_DOCUMENTS`, next to the comment
explaining why they are constants. This module is only the bookkeeping.

Two shapes of answer come out of here, and they are not the same question:

  `blocking_document(user)`   one indexed lookup, asked on every authenticated
                              request, so it checks only the documents that can
                              stop the app.
  `acceptance_state(user)`    the full picture, asked once per page load on
                              `/auth/me/`, so it may cost a little more.
"""

from django.conf import settings
from django.db import IntegrityError, transaction

from .models import LegalAcceptance


def document(key):
    return settings.LEGAL_DOCUMENTS[key]


def current_version(key):
    return document(key)["version"]


def blocking_keys():
    """The documents whose current version has to be accepted to use Trippy."""
    return tuple(key for key, doc in settings.LEGAL_DOCUMENTS.items() if doc["blocking"])


def _describe(key, seen_before=False):
    doc = document(key)
    return {
        "document": key,
        "label": doc["label"],
        "version": doc["version"],
        "path": doc["path"],
        "blocking": doc["blocking"],
        # Whether this person ever agreed to an *earlier* edition. It is the
        # difference between "read this" and "this has changed", and only the
        # server can tell them apart.
        "seen_before": seen_before,
    }


def _acceptances(user, keys):
    """Every version of the named documents this user has ever accepted.

    One query, returning a `{document: {version, ...}}` map. Small by
    construction: a handful of rows per account for the life of the account.
    """
    rows = LegalAcceptance.objects.filter(user=user, document__in=list(keys)).values_list(
        "document", "version"
    )
    seen = {}
    for key, version in rows:
        seen.setdefault(key, set()).add(version)
    return seen


def accepted_versions(user, keys=None):
    """Which of the named documents this user has accepted *at their current version*."""
    keys = tuple(keys if keys is not None else settings.LEGAL_DOCUMENTS)
    seen = _acceptances(user, keys)
    # Compared per document rather than against a pooled set of versions. Both
    # documents share a version string today, which is exactly the case where a
    # pooled check would pass one document off as the other.
    return {key for key in keys if current_version(key) in seen.get(key, ())}


def blocking_document(user):
    """The blocking document this user has not accepted, or None.

    Returns the first one rather than all of them: there is one today, and a
    screen that asks for two at once is a screen nobody reads.
    """
    keys = blocking_keys()
    if not keys:
        return None
    seen = _acceptances(user, keys)
    for key in keys:
        if current_version(key) not in seen.get(key, ()):
            return _describe(key, seen_before=bool(seen.get(key)))
    return None


def outstanding_documents(user):
    """Everything this user is behind on, blocking or not, in settings order."""
    keys = tuple(settings.LEGAL_DOCUMENTS)
    seen = _acceptances(user, keys)
    return [
        _describe(key, seen_before=bool(seen.get(key)))
        for key in keys
        if current_version(key) not in seen.get(key, ())
    ]


def acceptance_state(user):
    """What `/auth/me/` carries, so a page load learns this without a second call."""
    outstanding = outstanding_documents(user)
    return {
        "outstanding": outstanding,
        "blocking": next((doc for doc in outstanding if doc["blocking"]), None),
    }


def record_acceptance(user, keys, source):
    """Record agreement to the *current* version of each named document.

    The version is stamped here rather than taken from the caller. A client that
    could name the version it was accepting could name an old one, and the whole
    point of the record is that it says what the person actually saw.
    """
    for key in keys:
        try:
            # Its own atomic block: an IntegrityError aborts the surrounding
            # transaction on PostgreSQL, and accepting twice is not an error.
            with transaction.atomic():
                LegalAcceptance.objects.create(
                    user=user,
                    document=key,
                    version=current_version(key),
                    source=source,
                )
        except IntegrityError:
            continue
