from django.db import migrations


def verify_existing_emails(apps, schema_editor):
    """Marks the addresses of accounts that predate mandatory verification.

    REQUIRE_VERIFIED_EMAIL turns the login and API gates on for everyone at
    once. Without this, every account created while verification was optional
    would be locked out of an app it could use the day before, with no
    verification email ever sent to it.

    Only rows that exist when this runs are touched. Registrations after it go
    through the normal confirmation flow.
    """
    User = apps.get_model("auth", "User")
    EmailAddress = apps.get_model("account", "EmailAddress")

    for user in User.objects.exclude(email="").iterator():
        address = (
            EmailAddress.objects.filter(user_id=user.pk, email__iexact=user.email)
            .order_by("-primary", "id")
            .first()
        )
        if address is None:
            # No allauth row at all: accounts created through the admin or a
            # shell never got one, and is_email_verified() reads this table.
            EmailAddress.objects.create(
                user_id=user.pk,
                email=user.email,
                verified=True,
                primary=not EmailAddress.objects.filter(user_id=user.pk, primary=True).exists(),
            )
        elif not address.verified:
            address.verified = True
            address.save(update_fields=["verified"])


class Migration(migrations.Migration):

    dependencies = [
        ("account", "0009_emailaddress_unique_primary_email"),
        ("auth", "0012_alter_user_first_name_max_length"),
    ]

    operations = [
        # Irreversible on purpose: un-verifying every address would lock out
        # accounts that have since confirmed for real.
        migrations.RunPython(verify_existing_emails, migrations.RunPython.noop),
    ]
