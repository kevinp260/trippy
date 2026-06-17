from django.db import migrations, models

import apps.sharing.models


class Migration(migrations.Migration):
    dependencies = [
        ("sharing", "0002_rename_sharing_tri_trip_id_5e4ecf_idx_sharing_tri_trip_id_4e3c15_idx_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="tripsharelink",
            name="expires_at",
            field=models.DateTimeField(default=apps.sharing.models.default_share_link_expiry),
        ),
        migrations.AddIndex(
            model_name="tripsharelink",
            index=models.Index(fields=["trip", "expires_at"], name="sharing_tri_trip_id_ee55fd_idx"),
        ),
    ]
