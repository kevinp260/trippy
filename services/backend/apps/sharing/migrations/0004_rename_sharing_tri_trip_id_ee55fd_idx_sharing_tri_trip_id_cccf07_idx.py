from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("sharing", "0003_tripsharelink_expires_at"),
    ]

    operations = [
        migrations.RenameIndex(
            model_name="tripsharelink",
            new_name="sharing_tri_trip_id_cccf07_idx",
            old_name="sharing_tri_trip_id_ee55fd_idx",
        ),
    ]
