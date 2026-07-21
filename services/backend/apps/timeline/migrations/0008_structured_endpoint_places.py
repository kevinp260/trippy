import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("timeline", "0007_timelineitem_place_timelineplan_place"),
        ("trips", "0003_place_locality_fields"),
    ]

    operations = [
        migrations.AddField(
            model_name="timelineplan",
            name="origin_place",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="origin_timeline_plans", to="trips.place"),
        ),
        migrations.AddField(
            model_name="timelineplan",
            name="destination_place",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="destination_timeline_plans", to="trips.place"),
        ),
        migrations.AddField(
            model_name="travelleg",
            name="origin_place",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="origin_travel_legs", to="trips.place"),
        ),
        migrations.AddField(
            model_name="travelleg",
            name="destination_place",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="destination_travel_legs", to="trips.place"),
        ),
        migrations.AddField(
            model_name="timelineitem",
            name="origin_place",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="origin_timeline_items", to="trips.place"),
        ),
        migrations.AddField(
            model_name="timelineitem",
            name="destination_place",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="destination_timeline_items", to="trips.place"),
        ),
    ]
