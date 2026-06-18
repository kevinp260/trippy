from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("timeline", "0002_alter_timelineitem_options_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="timelineplan",
            name="check_in_opens_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="timelineplan",
            name="check_in_until_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="timelineplan",
            name="check_out_by_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]
