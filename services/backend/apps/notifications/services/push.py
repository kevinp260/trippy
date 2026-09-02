"""Sending one encrypted notification to one browser.

Web Push is two things wrapped together: VAPID, which signs the request so the
push service knows who is sending, and RFC 8291 encryption, which means the
push service relays a payload it cannot read. `pywebpush` does both; neither is
worth hand-rolling.
"""

from __future__ import annotations

import json
import logging

from django.conf import settings
from django.utils import timezone
from pywebpush import WebPushException, webpush


logger = logging.getLogger(__name__)

# A subscription is gone for good when the push service says so. 404 is "no
# such endpoint", 410 is "this one is retired" — both mean the browser cleared
# its site data, the app was uninstalled, or the permission was revoked.
# Retrying either forever is how these tables fill with addresses nobody reads.
DEAD_SUBSCRIPTION_STATUSES = {404, 410}


class PushNotConfigured(RuntimeError):
    """No VAPID keys, so nothing can be signed."""


def push_configured() -> bool:
    return bool(settings.VAPID_PUBLIC_KEY and settings.VAPID_PRIVATE_KEY)


def send_web_push(subscription, payload: dict) -> bool:
    """Deliver one payload. True when accepted, False when the row should go.

    Returns rather than raises for a dead subscription because the caller's job
    is to keep going: one retired phone must not stop a reminder reaching the
    laptop that is still listening.
    """
    if not push_configured():
        raise PushNotConfigured(
            "VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY must be set to send push "
            "notifications."
        )

    try:
        webpush(
            subscription_info={
                "endpoint": subscription.endpoint,
                "keys": {"p256dh": subscription.p256dh, "auth": subscription.auth},
            },
            data=json.dumps(payload),
            vapid_private_key=settings.VAPID_PRIVATE_KEY,
            vapid_claims={"sub": settings.VAPID_SUBJECT},
            timeout=10,
        )
    except WebPushException as exc:
        status = getattr(exc.response, "status_code", None)
        if status in DEAD_SUBSCRIPTION_STATUSES:
            logger.info(
                "Push subscription %s is gone (%s); removing it",
                subscription.pk,
                status,
            )
            subscription.delete()
            return False

        # Anything else — a timeout, a 5xx, a rate limit — is the push service
        # having a moment, not the subscription being wrong. Keep the row.
        logger.warning("Push to %s failed: %s", subscription.pk, exc)
        subscription.last_failed_at = timezone.now()
        subscription.save(update_fields=("last_failed_at", "updated_at"))
        return False

    subscription.last_seen_at = timezone.now()
    subscription.last_failed_at = None
    subscription.save(update_fields=("last_seen_at", "last_failed_at", "updated_at"))
    return True


def send_to_user(user, payload: dict) -> int:
    """Fan a payload out to every device this user has registered.

    Returns how many were accepted. Zero means nobody was reachable — every
    device is gone, or none was ever registered.
    """
    delivered = 0
    for subscription in list(user.push_subscriptions.all()):
        if send_web_push(subscription, payload):
            delivered += 1
    return delivered
