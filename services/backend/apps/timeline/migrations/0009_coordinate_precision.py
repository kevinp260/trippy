from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("timeline", "0008_structured_endpoint_places")]

    operations = [
        migrations.AlterField(
            model_name="timelineitem",
            name="latitude",
            field=models.DecimalField(
                blank=True, decimal_places=7, max_digits=9, null=True
            ),
        ),
        migrations.AlterField(
            model_name="timelineitem",
            name="longitude",
            field=models.DecimalField(
                blank=True, decimal_places=7, max_digits=10, null=True
            ),
        ),
        migrations.AlterField(
            model_name="timelineplan",
            name="latitude",
            field=models.DecimalField(
                blank=True, decimal_places=7, max_digits=9, null=True
            ),
        ),
        migrations.AlterField(
            model_name="timelineplan",
            name="longitude",
            field=models.DecimalField(
                blank=True, decimal_places=7, max_digits=10, null=True
            ),
        ),
    ]
