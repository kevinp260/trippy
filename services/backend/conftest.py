"""Fixtures every app's tests share.

There is one fixture, and it exists because of a decision in `apps/accounts/legal.py`:
an account that has not accepted the current Terms is refused everywhere except
a short allowlist. That is right for the product and wrong for a test suite,
where a hundred tests build a user through `create_user` and go on to test
something else entirely. Without this they would all be testing the acceptance
gate instead of their own subject.
"""

import pytest
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db.models.signals import post_save


# Tests never count towards a town, whatever the environment file says. Set here
# and not in a fixture, so that it holds before the first fixture makes a user.
settings.APPVILLE["URL"] = ""


@pytest.fixture(autouse=True)
def accept_current_legal_documents():
    """Treat a user built in a test as one that registered through the form.

    Registration records agreement to the documents in force, so this makes
    `create_user` mean the same thing. The tests that are *about* acceptance
    delete these rows to get the un-accepted account back.
    """
    from apps.accounts.legal import record_acceptance
    from apps.accounts.models import LegalAcceptance

    def accept(sender, instance, created, **kwargs):
        if created:
            record_acceptance(
                instance,
                settings.LEGAL_DOCUMENTS,
                LegalAcceptance.Source.REGISTRATION,
            )

    post_save.connect(accept, sender=get_user_model(), dispatch_uid="test-legal")
    yield
    post_save.disconnect(sender=get_user_model(), dispatch_uid="test-legal")
