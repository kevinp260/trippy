from django.db import migrations


def label_existing_media(apps, schema_editor):
    """Say what the old pipeline actually did to these files.

    Every photo used to be re-encoded to WebP on upload, so leaving them at the
    field default of "original" would be false — and would tell a future
    recompression pass it is safe to encode them again, stacking generational
    loss. Videos were never touched, so they really are originals and stay.
    """
    MediaAsset = apps.get_model("attachments", "MediaAsset")
    MediaAsset.objects.filter(
        media_type="photo",
        content_type="image/webp",
    ).update(compression="balanced")


class Migration(migrations.Migration):

    dependencies = [
        ("attachments", "0006_mediaasset_compression"),
    ]

    operations = [
        migrations.RunPython(label_existing_media, migrations.RunPython.noop),
    ]
