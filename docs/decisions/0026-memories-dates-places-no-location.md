# 0026 — Memories are dated from the file, placed from the timeline, and stored without location

- **Status:** Accepted
- **Date:** 2026-11-07

## Context

`captured_at` could only be set by hand, so memories were dated and sorted by
upload time, and arrived "Unassigned" until each one was edited (issue #18,
UX upgrade #23). Kevin agreed on 3 November 2026 to read photo metadata, with
the Privacy Policy updated, and the issue's default was not to read GPS.

While working on it: "Original", the default compression, stores the file as
picked, and a phone writes its GPS position into that file. Trippy never read
it, but anyone who can open the trip could download the photo and read it.
Kevin decided on 7 November 2026 to remove it on upload, and to leave memories
already uploaded as they are.

## Decision

- **The capture date is read in the browser** (`lib/media-metadata.ts`), from
  the original file, before any compression: EXIF `DateTimeOriginal` and
  `OffsetTimeOriginal` (falling back to `DateTime`) in JPEG, PNG and WebP, and
  the movie header's creation time in MP4 and MOV. Not on the server, because
  Balanced and Space saver copies are re-encoded through a canvas and arrive
  without metadata. A wall-clock time without an offset is read in the trip's
  time zone. It is sent as `captured_at` and can be changed later.
- **Location is never read.** The reader stops at the date fields.
- **Location is removed on the server** (`apps/attachments/location.py`), in
  the upload serializer, before the file is stored: EXIF GPS and XMP `GPS…`
  values in JPEG, PNG and WebP; `©xyz` and `loci` boxes and location metadata
  items in MP4 and MOV. Bytes are blanked in place, never removed, so the file
  keeps its length (the quota checked the size before storing), its pixels,
  orientation and capture date. Done on the server rather than in the browser
  so that an older copy of the app, which the offline service worker can keep
  running, cannot store a location.
- **A motion photo is kept as its still picture** (added 2026-12-25). An
  Android phone saves one as a JPEG with a short video at its end, which can be
  most of the file and can carry its own location. The browser leaves the video
  out before sending, at every size (`lib/still-photo.ts`). The server blanks
  the location in it if one arrives another way.
- **Places are suggested from the timeline**, in the browser
  (`components/trippy/memory-days.ts`): the saved place of the timeline item
  running at the capture time (between its start and end; two hours after the
  start if it has no end; the latest-started if several). Only places saved to
  the trip are suggested.
- **The person confirms once per day.** The upload tray groups files by trip
  day and offers "Use these places" for each day; the grid offers "Tag N" for a
  day's memories that have a date but no place. A place chosen by hand is never
  overwritten.
- **The grid reads by day**, in trip order, on the trip's calendar, with
  undated memories last under "No date". The rail lists only places with
  memories. Captions show the title or the place, and the time; the filename
  moved to the edit dialog. "Create recap", disabled since it was added, is
  hidden until recaps exist.

## Alternatives

- Read GPS and suggest places from coordinates: not taken, per the issue's
  default; the timeline already says where the person meant to be.
- Keep originals byte-for-byte and say in the Privacy Policy that they carry
  their location: offered and not chosen.
- Fill in dates for memories already uploaded from their stored files:
  offered and not chosen.

## Consequences

- A day's photos need one confirm, not one edit each.
- Memories uploaded before this change keep any location in their stored
  files, and keep no capture date; the Privacy Policy (3.4) says so. Removing
  the location from them would need a one-off command over stored files.
- WebM is not stripped: phones do not write location into it.
- Ticket and document attachments (`TimelineItemAttachment`) are not stripped;
  a photographed ticket can still carry a location.
- The suggestion is only as good as the timeline: a photo taken between items,
  or at a place not saved to the trip, gets no suggestion.
