# API

Base path:

```txt
/api/v1/
```

## Auth

```txt
POST /auth/register/
POST /auth/login/
POST /auth/google/
POST /auth/refresh/
POST /auth/logout/
GET  /auth/me/
PATCH /auth/me/
POST /auth/password/
POST /auth/password/reset/
POST /auth/password/reset/confirm/
POST /auth/resend-verification/
GET  /auth/verify-email/{key}/
GET  /auth/account/legal/
POST /auth/account/legal/
GET  /auth/account/deletion/
POST /auth/account/deletion/
DELETE /auth/account/deletion/
GET  /auth/account/export/
POST /auth/account/export/
GET  /auth/account/export/{id}/download/
```

`POST /auth/google/` takes either `{"code", "code_verifier"}` or
`{"credential": "<google id token>"}`, and returns the same `{access, refresh}`
pair as `/auth/login/`. The web app uses the first form: the Next.js routes
`/api/auth/google/start` and `/api/auth/google/callback` run the authorization
code flow with PKCE and hand the code to Django to redeem. The ID-token form is
for clients that get a token straight from Google. The token is verified server-side against Google's certificates,
including its audience, and the sign-in is refused unless Google reports the
address as verified. A Google identity for an address that already has an
account is linked to it.

`POST /auth/register/` requires `accept_terms: true`. The field is required
rather than defaulted: a request that never mentions the Terms is exactly the
account nobody could show agreement for. One tick records both documents — the
Terms agreed to, the Privacy Policy acknowledged as read — and the server stamps
the version from `settings.LEGAL_DOCUMENTS`, never taking it from the request.

`GET /auth/account/legal/` returns `{outstanding, blocking}`: every document
whose current version this account has not accepted, and the one that stops the
app, or `null`. Each entry carries `document`, `label`, `version`, `path`,
`blocking` and `seen_before` — the last being whether an earlier edition was
agreed to, which is the difference between "read this" and "this has changed".
`POST` takes `{"documents": ["terms", ...]}` and records agreement to their
current versions; accepting twice is the same acceptance, not a second one.

While a blocking document is outstanding, every authenticated endpoint returns
`403` with `code: "legal_acceptance_required"` and the document in the body,
except `/auth/me/`, `/auth/logout/`, `/auth/refresh/`, `/auth/account/legal/`
and the deletion and export routes — agreeing to a new contract is never the
price of leaving. Deletion is checked first and wins. `/auth/me/` carries
`legal` for the same reason it carries `deletion_scheduled_for`.

`POST /auth/password/reset/` takes `{"email": ...}` and always answers `200`
with the same body, whether or not an account exists. `POST
/auth/password/reset/confirm/` takes `{"key", "new_password"}`, where the key is
the opaque value from the emailed link, and returns `204`. A reset revokes every
refresh token the account holds and removes its push devices. `POST /auth/password/`
keeps other sessions unless the request sets `sign_out_everywhere: true`. In that
case every refresh token is revoked, and every push device except `keep_device`
(the endpoint of the browser asking) is removed. See
`docs/decisions/0010-password-change-keeps-sessions.md`.

`GET /auth/account/deletion/` returns whether a deletion is pending, when it is
due, and an impact summary naming each owned trip that would be **transferred**
to an editor and each that would be **deleted**. `POST` schedules it and needs
re-authentication — `current_password`, or `credential` for an account that
signs in with Google and has no usable password. It revokes every refresh token
the account holds and returns a fresh pair, because the person has to stay
signed in to be able to cancel. `DELETE` cancels.

While a deletion is pending the account is locked: every authenticated endpoint
returns `403` with `code: "account_scheduled_for_deletion"` except `/auth/me/`,
`/auth/logout/`, `/auth/refresh/` and the account deletion and export routes.
The check lives in the authentication class rather than a permission class,
because most views set their own `permission_classes` and would drop a global
one. `/auth/me/` carries `deletion_scheduled_for` so a client learns the state
on its first request rather than by having something else refused.

Media responses carry cache headers, which is the difference between a memories
page costing its photos once and costing them on every visit.
`GET /media/{id}/download/` answers `private, max-age=<MEDIA_CACHE_MAX_AGE_SECONDS>,
immutable` — safe because a media file cannot be replaced and its storage key is
the asset's own UUID, so the URL and the bytes are the same thing.
It also takes `Range` (`206`, or `416` past the end) and `If-None-Match`
(`304`), like `GET /attachments/{id}/download/`.
`?size=small` or `?size=screen` asks for a smaller WebP copy. The media record
lists the ones there are in `copies`, and `copies_pending` says that a photo is
still in line for them. For a size that is not there the answer is the file
itself, with `private, no-cache`.
`GET /trips/{id}/media/` answers `private, no-cache` with an `ETag` over the
newest `updated_at`, the row count and the query string; send it back as
`If-None-Match` and an unchanged list returns `304` with no body.

`POST /auth/account/export/` queues a full archive — a JSON document plus every
media file and attachment — built by the account worker. `GET` reports its
status; the download streams the zip once it is `ready`. Exports expire after
`ACCOUNT_EXPORT_TTL_DAYS` and are swept along with their files.

Email verification is mandatory when `REQUIRE_VERIFIED_EMAIL` is on: login
returns `403` with `code: "email_verification_required"`, and every other
authenticated endpoint returns the same through the default permission class.
Accounts created through Google skip it, having already proved the address.

## Trips

```txt
GET    /trips/
POST   /trips/
GET    /trips/{trip_id}/
PATCH  /trips/{trip_id}/
DELETE /trips/{trip_id}/
```

Trip list filters:

```txt
?status=upcoming|past|draft
?search=spain
?ordering=start_date|-start_date|created_at|-created_at
```

Without an explicit `ordering`, trip collections use travel priority: current trips,
nearest upcoming trips, most recently completed trips, then undated trips.

`cover_media` is the id of the photo somebody picked as the trip's cover, or
`null` when nobody has. Owners and editors set it with `PATCH`; it has to be a
ready photo of the same trip, and `null` takes it back. Deleting the photo also
makes it `null`. Its file comes from `GET /media/{id}/download/`.

## Timeline

```txt
GET    /trips/{trip_id}/timeline/
POST   /trips/{trip_id}/timeline/
POST   /trips/{trip_id}/timeline/reorder/
GET    /trips/{trip_id}/calendar/
GET    /timeline-items/today/
GET    /timeline-items/{item_id}/
PATCH  /timeline-items/{item_id}/
DELETE /timeline-items/{item_id}/
```

Timeline list should return sorted items plus computed gap metadata.

Timeline query options:

```txt
?q=madrid
?type=flight|train|bus|hotel|event|activity|restaurant|transport|reminder|custom
?status=planned|booked|completed|cancelled
?view=chronological|manual
?has_links=true|false
?has_attachments=true|false
?has_open_checklist=true|false
```

Manual reorder expects the full current trip item list:

```json
{
  "item_ids": ["uuid-1", "uuid-2", "uuid-3"]
}
```

Today mode supports an explicit browser date/timezone:

```txt
?date=2026-06-16&timezone=Europe/Madrid
```

Example response shape:

```json
{
  "trip": {
    "id": "uuid",
    "title": "Spain Trip"
  },
  "items": [
    {
      "id": "uuid",
      "trip": "uuid",
      "trip_title": "Spain Trip",
      "trip_timezone": "Europe/Madrid",
      "type": "train",
      "title": "Valencia to Madrid train",
      "start_at": "2026-06-19T18:00:00Z",
      "end_at": "2026-06-19T20:00:00Z",
      "be_there_at": "2026-06-19T17:30:00Z",
      "location_name": "Valencia Joaquín Sorolla",
      "maps_url": "https://maps.example",
      "provider_name": "Renfe",
      "reference_code": "ABC123",
      "links_count": 1,
      "attachments_count": 1,
      "checklist_open_count": 2,
      "gap_after": {
        "minutes": 300,
        "label": "free_time",
        "text": "5h until next item"
      }
    }
  ]
}
```

## Attachments

```txt
POST   /timeline-items/{item_id}/attachments/
GET    /attachments/{attachment_id}/download/
DELETE /attachments/{attachment_id}/
```

Attachment download must enforce permissions. Do not expose private media files directly through public Nginx paths.

## Links

```txt
POST   /timeline-items/{item_id}/links/
PATCH  /links/{link_id}/
DELETE /links/{link_id}/
```

## Checklist

```txt
POST   /timeline-items/{item_id}/checklist/
PATCH  /checklist/{checklist_id}/
DELETE /checklist/{checklist_id}/
```

## Timeline plans

A plan is the booking; the timeline items are the moments it produces
(departure, arrival, check-in, check-out and so on).

```txt
GET    /trips/{trip_id}/plans/
POST   /trips/{trip_id}/plans/
GET    /timeline-plans/{plan_id}/
PATCH  /timeline-plans/{plan_id}/
DELETE /timeline-plans/{plan_id}/
POST   /timeline-plans/{plan_id}/attachments/
POST   /timeline-plans/{plan_id}/links/
```

## Places and destinations

```txt
GET    /trips/{trip_id}/places/
POST   /trips/{trip_id}/places/
POST   /trips/{trip_id}/places/verify-url/
GET    /trips/{trip_id}/places/{trip_place_id}/
PATCH  /trips/{trip_id}/places/{trip_place_id}/
DELETE /trips/{trip_id}/places/{trip_place_id}/
GET    /trips/{trip_id}/destinations/
POST   /trips/{trip_id}/destinations/
GET    /trips/{trip_id}/destinations/{destination_id}/
PATCH  /trips/{trip_id}/destinations/{destination_id}/
DELETE /trips/{trip_id}/destinations/{destination_id}/
GET    /trips/{trip_id}/destination-candidates/
```

`verify-url` reads coordinates and names out of a pasted Google, Apple or
OpenStreetMap link without making a network request. Short links come back as
unresolved.

## Trip views

```txt
GET /trips/globe/
GET /trips/search/?q=
GET /trips/{trip_id}/overview/
GET /trips/{trip_id}/dashboard/
GET /trips/{trip_id}/map-data/
GET /trips/{trip_id}/weather/
GET /trips/{trip_id}/storage/
```

These are derived reads over existing data; nothing they return is stored.

`search` looks across every trip the user can open (owner, editor or reader)
and the bookings inside them: titles (including generated ones), booking
references (plan and legs, spaces and case ignored), providers, and place
names, towns and addresses; plus trip titles, main locations and destinations.
It returns `{query, groups, truncated}`. Each group is
`{trip: {id, title, main_location, start_date, end_date}, trip_matched,
results}`, and each result is `{plan_id, item_id, type, title, matched_field,
matched_value, at}`. `matched_field` is one of `reference`, `provider`, `title`
or `place`, best first. `item_id` is the booking's first moment, the page to
open. At least 2 characters; at most 8 results per trip and 30 in all. See
`docs/decisions/0023-search-inside-bookings.md`.

`dashboard` takes `?date=YYYY-MM-DD&timezone=<IANA zone>` (both optional; the
date defaults to today in that zone, the zone to the trip's) and returns:

- `today_items`: the timeline items on that date.
- `tomorrow_items`: the timeline items on the day after.
- `next_item`: the next moment from now, as a full timeline item, wherever it
  falls (today, tomorrow or later), or `null`.
- `current_city`: the town you are in now ("Valencia"), from the latest
  arrival, transfer or placed moment up to now, skipping departures, with
  tonight's stay as the fallback. `null` when the date asked for is not today
  or nothing places you. See `docs/decisions/0020-trip-mode-next-thing-first.md`.
- `current_lodging`: the check-in item of the stay whose check-in and check-out
  dates cover the date, on any night of it, or `null`. A stay without a
  check-out time counts on its check-in day only; on a changeover day the stay
  being checked into wins.
- `current_lodging_check_out_at`: that stay's check-out time, or `null`.
- `alerts`: `{start_date, end_date, missing_information, tight_gap_warnings}`
  for items on the date and the day after. Each missing detail is
  `{item_id, text}`; tight gaps have the same shape as in `summary`.
- `summary`: the whole trip's summary, as `/summary/` returns it.

See `docs/decisions/0016-today-shows-the-stay-and-near-alerts.md`.

## Memories

```txt
GET    /trips/{trip_id}/media/
POST   /trips/{trip_id}/media/
GET    /media/{media_id}/
PATCH  /media/{media_id}/
DELETE /media/{media_id}/
GET    /media/{media_id}/download/
POST   /media/{media_id}/poster/
```

`POST /trips/{trip_id}/media/` is multipart: `file`, `compression`, and
optionally `source_filename`, `title`, `place` (a place saved to the trip) and
`captured_at`. The browser reads `captured_at` from the file before it is
compressed, since a compressed copy has lost its metadata. Before the file is
stored, the server blanks any location in it (`apps/attachments/location.py`):
EXIF and XMP GPS in JPEG, PNG and WebP, `©xyz`, `loci` and location metadata
keys in MP4 and MOV, also in the video inside a motion photo. Nothing else in the file changes, its length included.

`POST /media/{media_id}/poster/` takes a picture of a video (`poster`, multipart,
5 MB at most) from whoever may edit the trip, and answers `204`. It becomes the
video's `small` copy. The first one stays; later ones are ignored.

## Reminders and push

```txt
GET    /notifications/settings/
PATCH  /notifications/settings/
DELETE /notifications/devices/{device_id}/
GET    /timeline-items/{item_id}/reminder/
PUT    /timeline-items/{item_id}/reminder/
DELETE /timeline-items/{item_id}/reminder/
/notify/...   kvn-notify's own routes: VAPID key, subscriptions, test push, preferences
```

## Summary endpoint

```txt
GET /trips/{trip_id}/summary/
```

Return:

- next upcoming item
- missing-information suggestions
- tight gap warnings
- total planned/booked/completed items
- date range
- item counts by type

## Sharing

```txt
POST   /trips/{trip_id}/share-links/
GET    /trips/{trip_id}/share-links/
GET    /trips/{trip_id}/members/
PATCH  /trips/{trip_id}/members/{membership_id}/
DELETE /trips/{trip_id}/members/{membership_id}/
POST   /share/{token}/join/
DELETE /share-links/{share_link_id}/
```

Owners stay owners.
Joined users can be `reader` or `editor`.
Share links assign the role when a signed-in user joins the trip.
Invite links expire after 24 hours.
`POST /trips/{trip_id}/share-links/` may return the current active link for the requested role instead of creating a duplicate.

## Practical exports

```txt
GET /trips/{trip_id}/calendar/
```

Calendar export returns an `.ics` attachment containing every dated trip item.

## Error format

Use consistent validation errors:

```json
{
  "detail": "Validation failed.",
  "errors": {
    "title": ["This field is required."]
  }
}
```
