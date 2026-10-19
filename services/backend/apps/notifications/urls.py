from django.urls import path

from .views import DeviceDeleteView, ItemReminderView, NotificationSettingView

# Subscribing a browser, the push key and test pushes are kvn-notify's own
# endpoints, mounted at /notify/ in apps/common/urls.py.
urlpatterns = [
    path(
        "notifications/settings/",
        NotificationSettingView.as_view(),
        name="notification-settings",
    ),
    path(
        "notifications/devices/<int:device_id>/",
        DeviceDeleteView.as_view(),
        name="notification-device-delete",
    ),
    path(
        "timeline-items/<uuid:item_id>/reminder/",
        ItemReminderView.as_view(),
        name="item-reminder",
    ),
]
