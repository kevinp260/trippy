# 05 — Backend Django Plan

## Django apps

```txt
services/backend/
  config/
  apps/
    accounts/
    trips/
    timeline/
    attachments/
    sharing/
    common/
```

## Settings layout

```txt
config/settings/
  base.py
  dev.py
  staging.py
  prod.py
```

Environment variable:

```txt
DJANGO_SETTINGS_MODULE=config.settings.dev
```

## Dependencies

Recommended starting dependencies:

```txt
Django
Django REST Framework
psycopg
python-dotenv or django-environ
Pillow
Gunicorn
django-cors-headers
djangorestframework-simplejwt
pytest
pytest-django
ruff
```

## Backend implementation notes

- Use UUID primary keys for public-facing models.
- Use `created_at` and `updated_at` consistently.
- Keep timeline calculations in a separate service module, for example:

```txt
apps/timeline/services/timeline_ordering.py
apps/timeline/services/gap_calculator.py
apps/timeline/services/warnings.py
```

## Permissions

Rules:

- Trip owner can manage all trip data.
- Editor can create/update timeline items if participant support is implemented.
- Viewer can read only.
- Share-token viewer can read only.
- Attachments require the same permission as the parent item/trip.

## File handling

- Validate extension and content type.
- Enforce max upload size.
- Optimize trip cover images synchronously and trip media photos through the
  `media_worker`: correct EXIF orientation, resize the longest edge to
  `MEDIA_IMAGE_MAX_DIMENSION`, and encode as WebP using
  `MEDIA_IMAGE_WEBP_QUALITY` and `MEDIA_IMAGE_WEBP_METHOD`. Media uploads move
  through pending, processing, ready, or failed states.
- Preserve the user's original media filename as metadata while reporting the
  stored object's actual content type, byte size, and dimensions through the API.
- Store files under a structured path:

```txt
media/trips/{trip_id}/timeline/{item_id}/{filename}
```

- Do not expose raw media publicly for private trips.
- Use a protected download endpoint.

## Admin

Register admin screens for:

- Trip
- TimelineItem
- TimelineItemAttachment
- TimelineItemLink
- ChecklistItem
- TripShareLink

Admin is not the main app UI.

## Management commands

Useful future commands:

```txt
python manage.py clear_expired_share_links
python manage.py scan_missing_files
python manage.py generate_demo_trip
```

## Tests

Minimum backend tests:

- Trip CRUD permissions.
- Timeline sorting.
- Gap calculation.
- Attachment upload validation.
- Attachment download permissions.
- Share-token read-only behavior.
