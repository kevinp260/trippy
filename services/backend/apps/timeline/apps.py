from django.apps import AppConfig


class TimelineConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.timeline"
    verbose_name = "Timeline"

    def ready(self):
        import apps.timeline.signals  # noqa: F401
