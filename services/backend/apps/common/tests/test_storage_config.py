import pytest
from django.core.exceptions import ImproperlyConfigured

from config.storage import build_storages


S3_ENVIRONMENT_VARIABLES = (
    "AWS_STORAGE_BUCKET_NAME",
    "AWS_LOCATION",
    "AWS_S3_REGION_NAME",
    "AWS_S3_ENDPOINT_URL",
    "AWS_S3_ADDRESSING_STYLE",
    "AWS_ACCESS_KEY_ID",
    "AWS_SECRET_ACCESS_KEY",
    "AWS_SESSION_TOKEN",
)


def clear_s3_environment(monkeypatch):
    for name in S3_ENVIRONMENT_VARIABLES:
        monkeypatch.delenv(name, raising=False)


def test_local_storage_is_the_default(monkeypatch, tmp_path):
    clear_s3_environment(monkeypatch)

    storages = build_storages(
        use_s3=False,
        media_root=str(tmp_path),
        media_url="/media/",
    )

    assert storages["default"] == {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
        "OPTIONS": {
            "location": str(tmp_path),
            "base_url": "/media/",
        },
    }
    assert storages["staticfiles"]["BACKEND"].endswith("StaticFilesStorage")


def test_s3_storage_supports_compatible_provider_settings(monkeypatch):
    clear_s3_environment(monkeypatch)
    monkeypatch.setenv("AWS_STORAGE_BUCKET_NAME", "trippy-media")
    monkeypatch.setenv("AWS_LOCATION", "media")
    monkeypatch.setenv("AWS_S3_REGION_NAME", "eu-central-1")
    monkeypatch.setenv("AWS_S3_ENDPOINT_URL", "https://objects.example.com")
    monkeypatch.setenv("AWS_S3_ADDRESSING_STYLE", "path")
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "example-access-key")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "example-secret-key")
    monkeypatch.setenv("AWS_SESSION_TOKEN", "example-session-token")

    storages = build_storages(
        use_s3=True,
        media_root="/app/media",
        media_url="/media/",
    )
    options = storages["default"]["OPTIONS"]

    assert storages["default"]["BACKEND"] == "storages.backends.s3.S3Storage"
    assert options["bucket_name"] == "trippy-media"
    assert options["location"] == "media"
    assert options["region_name"] == "eu-central-1"
    assert options["endpoint_url"] == "https://objects.example.com"
    assert options["addressing_style"] == "path"
    assert options["access_key"] == "example-access-key"
    assert options["secret_key"] == "example-secret-key"
    assert options["security_token"] == "example-session-token"
    assert options["default_acl"] is None
    assert options["file_overwrite"] is False
    assert options["querystring_auth"] is True
    assert options["signature_version"] == "s3v4"


def test_s3_storage_allows_the_boto_credential_chain(monkeypatch):
    clear_s3_environment(monkeypatch)
    monkeypatch.setenv("AWS_STORAGE_BUCKET_NAME", "trippy-media")

    storages = build_storages(
        use_s3=True,
        media_root="/app/media",
        media_url="/media/",
    )

    options = storages["default"]["OPTIONS"]
    assert "access_key" not in options
    assert "secret_key" not in options
    assert "security_token" not in options


def test_s3_storage_requires_a_bucket(monkeypatch):
    clear_s3_environment(monkeypatch)

    with pytest.raises(ImproperlyConfigured, match="AWS_STORAGE_BUCKET_NAME"):
        build_storages(
            use_s3=True,
            media_root="/app/media",
            media_url="/media/",
        )


@pytest.mark.parametrize("missing_name", ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"])
def test_s3_storage_rejects_partial_static_credentials(monkeypatch, missing_name):
    clear_s3_environment(monkeypatch)
    monkeypatch.setenv("AWS_STORAGE_BUCKET_NAME", "trippy-media")
    provided_name = (
        "AWS_SECRET_ACCESS_KEY"
        if missing_name == "AWS_ACCESS_KEY_ID"
        else "AWS_ACCESS_KEY_ID"
    )
    monkeypatch.setenv(provided_name, "only-one-credential")

    with pytest.raises(ImproperlyConfigured, match="must be set together"):
        build_storages(
            use_s3=True,
            media_root="/app/media",
            media_url="/media/",
        )


def test_s3_storage_rejects_unknown_addressing_style(monkeypatch):
    clear_s3_environment(monkeypatch)
    monkeypatch.setenv("AWS_STORAGE_BUCKET_NAME", "trippy-media")
    monkeypatch.setenv("AWS_S3_ADDRESSING_STYLE", "unknown")

    with pytest.raises(ImproperlyConfigured, match="AWS_S3_ADDRESSING_STYLE"):
        build_storages(
            use_s3=True,
            media_root="/app/media",
            media_url="/media/",
        )


@pytest.mark.parametrize("location", ["/media", "media/", "media//photos", "../media"])
def test_s3_storage_rejects_invalid_location_prefix(monkeypatch, location):
    clear_s3_environment(monkeypatch)
    monkeypatch.setenv("AWS_STORAGE_BUCKET_NAME", "trippy-media")
    monkeypatch.setenv("AWS_LOCATION", location)

    with pytest.raises(ImproperlyConfigured, match="AWS_LOCATION"):
        build_storages(
            use_s3=True,
            media_root="/app/media",
            media_url="/media/",
        )
