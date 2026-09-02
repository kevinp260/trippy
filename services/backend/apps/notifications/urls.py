from django.urls import path

from .views import (
    ItemReminderView,
    NotificationSettingView,
    PushSubscriptionCreateView,
    PushSubscriptionDeleteView,
    VapidKeyView,
)

urlpatterns = [
    path("notifications/vapid-key/", VapidKeyView.as_view(), name="vapid-key"),
    path(
        "notifications/settings/",
        NotificationSettingView.as_view(),
        name="notification-settings",
    ),
    path(
        "notifications/subscriptions/",
        PushSubscriptionCreateView.as_view(),
        name="push-subscription-create",
    ),
    path(
        "notifications/subscriptions/<uuid:subscription_id>/",
        PushSubscriptionDeleteView.as_view(),
        name="push-subscription-delete",
    ),
    path(
        "timeline-items/<uuid:item_id>/reminder/",
        ItemReminderView.as_view(),
        name="item-reminder",
    ),
]
