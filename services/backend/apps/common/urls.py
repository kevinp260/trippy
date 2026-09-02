from django.urls import include, path

from .views import HealthCheckView

urlpatterns = [
    path("auth/", include("apps.accounts.urls")),
    path("health/", HealthCheckView.as_view(), name="health"),
    path("", include("apps.trips.urls")),
    path("", include("apps.timeline.urls")),
    path("", include("apps.attachments.urls")),
    path("", include("apps.sharing.urls")),
    path("", include("apps.notifications.urls")),
]
