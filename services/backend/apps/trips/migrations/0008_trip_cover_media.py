"""The photo somebody picked as a trip's cover.

Adds one empty column. Nobody has picked yet, so every trip keeps the cover it
shows today.
"""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("attachments", "0009_media_copies"),
        ("trips", "0007_trip_storage_override_bytes"),
    ]

    operations = [
        migrations.AddField(
            model_name="trip",
            name="cover_media",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="+",
                to="attachments.mediaasset",
            ),
        ),
    ]
