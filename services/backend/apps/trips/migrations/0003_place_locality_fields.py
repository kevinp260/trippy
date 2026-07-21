from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("trips", "0002_place_tripdestination_tripplace"),
    ]

    operations = [
        migrations.AddField(
            model_name="place",
            name="country_code",
            field=models.CharField(blank=True, max_length=2),
        ),
        migrations.AddField(
            model_name="place",
            name="locality_name",
            field=models.CharField(blank=True, max_length=255, null=True),
        ),
        migrations.AddField(
            model_name="place",
            name="provider_country_code",
            field=models.CharField(blank=True, max_length=2),
        ),
        migrations.AddField(
            model_name="place",
            name="provider_locality_name",
            field=models.CharField(blank=True, max_length=255, null=True),
        ),
    ]
