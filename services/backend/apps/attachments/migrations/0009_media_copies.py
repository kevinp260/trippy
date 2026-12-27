"""Room for the smaller copies of a photo.

Adds columns and touches no file. Existing photos get their copies from the
media worker afterwards, one at a time, because `copies_made_at` is null.
"""

from django.db import migrations, models

import apps.attachments.models


class Migration(migrations.Migration):

    dependencies = [
        ("attachments", "0008_mediaasset_uploaded_by"),
    ]

    operations = [
        migrations.AddField(
            model_name="mediaasset",
            name="small_file",
            field=models.FileField(
                blank=True,
                help_text="For a grid. A video's is a picture of its first moment.",
                max_length=255,
                upload_to=apps.attachments.models.media_copy_upload_to,
            ),
        ),
        migrations.AddField(
            model_name="mediaasset",
            name="screen_file",
            field=models.FileField(
                blank=True,
                help_text="Fills a phone. Empty when the file is hardly larger.",
                max_length=255,
                upload_to=apps.attachments.models.media_copy_upload_to,
            ),
        ),
        migrations.AddField(
            model_name="mediaasset",
            name="copies_made_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="mediaasset",
            name="copies_started_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="mediaasset",
            name="copies_attempts",
            field=models.PositiveSmallIntegerField(default=0),
        ),
        migrations.AddIndex(
            model_name="mediaasset",
            index=models.Index(
                condition=models.Q(("copies_made_at__isnull", True), ("media_type", "photo")),
                fields=["-created_at"],
                name="attachments_media_copies_idx",
            ),
        ),
    ]
