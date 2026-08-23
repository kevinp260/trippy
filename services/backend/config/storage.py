import os

from django.core.exceptions import ImproperlyConfigured


def _optional_env(name: str) -> str | None:
    return os.getenv(name) or None


def build_storages(
    *,
    use_s3: bool,
    media_root: str,
    media_url: str,
) -> dict[str, dict]:
    storages = {
        "staticfiles": {
            "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage",
        }
    }

    if not use_s3:
        storages["default"] = {
            "BACKEND": "django.core.files.storage.FileSystemStorage",
            "OPTIONS": {
                "location": media_root,
                "base_url": media_url,
            },
        }
        return storages

    bucket_name = _optional_env("AWS_STORAGE_BUCKET_NAME")
    if not bucket_name:
        raise ImproperlyConfigured(
            "AWS_STORAGE_BUCKET_NAME is required when USE_S3_STORAGE is enabled."
        )

    access_key = _optional_env("AWS_ACCESS_KEY_ID")
    secret_key = _optional_env("AWS_SECRET_ACCESS_KEY")
    if bool(access_key) != bool(secret_key):
        raise ImproperlyConfigured(
            "AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY must be set together."
        )

    addressing_style = _optional_env("AWS_S3_ADDRESSING_STYLE")
    if addressing_style not in {None, "path", "virtual"}:
        raise ImproperlyConfigured(
            "AWS_S3_ADDRESSING_STYLE must be either 'path' or 'virtual'."
        )

    location = _optional_env("AWS_LOCATION")
    if location and (
        location.startswith("/")
        or location.endswith("/")
        or any(part in {"", ".", ".."} for part in location.split("/"))
    ):
        raise ImproperlyConfigured(
            "AWS_LOCATION must be a relative S3 key prefix without leading, "
            "trailing, or repeated slashes."
        )

    options = {
        "bucket_name": bucket_name,
        "default_acl": None,
        "file_overwrite": False,
        "querystring_auth": True,
        "signature_version": "s3v4",
    }
    optional_options = {
        "region_name": _optional_env("AWS_S3_REGION_NAME"),
        "endpoint_url": _optional_env("AWS_S3_ENDPOINT_URL"),
        "addressing_style": addressing_style,
        "location": location,
        "access_key": access_key,
        "secret_key": secret_key,
        "security_token": _optional_env("AWS_SESSION_TOKEN"),
    }
    options.update(
        {name: value for name, value in optional_options.items() if value is not None}
    )

    storages["default"] = {
        "BACKEND": "storages.backends.s3.S3Storage",
        "OPTIONS": options,
    }
    return storages
