from django.db.models.signals import pre_delete
from django.dispatch import receiver

from .models import TimelineItem, TimelineOccurrencePlacement


@receiver(pre_delete, sender=TimelineItem)
def clear_dependent_occurrence_placements(sender, instance, **kwargs):
    TimelineOccurrencePlacement.objects.filter(anchor_item=instance).delete()
