# 0041 — A grid shows small copies, and the file stays as it was

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

Memories showed every photo by loading its file whole. A day of originals was
over 100 MB to draw tiles of 200 pixels: on a copy with 7 MB photos and a
30 Mbit/s connection, the first screen took 26 seconds and 71 MB. 0039 keeps
that from holding up the rest of the app, but it does not make it quick.

A video had to be opened by every phone to show what it looks like.

## Decision

- Each photo gets two smaller copies: `small` (720 pixels on the longest side)
  for a grid, `screen` (1600) for the viewer. WebP, upright, no camera details.
  `screen` is left out when the file is hardly larger.
- **The file somebody added is only read.** It is what Download gives, what the
  export holds, what counts towards the allowance, and what the viewer loads
  when somebody zooms in or the window is larger than 1600 pixels.
- `media_worker` makes them, one photo at a time and with a low priority, newest
  first, after photos that are new. Its queue is `copies_made_at` being null, so
  the photos from before are in it as well: nothing has to be run by hand, and
  stopping it or running it twice does no harm.
- A photo added a moment ago says "Getting ready" for the seconds this takes. An
  older one still in line is shown whole, as before.
- A video's `small` is a picture of its first moment. The server cannot open a
  video, so the browser of somebody who may edit the trip makes it the first time it
  draws one, and sends it. The server makes its own file from it and keeps the
  first one.
- A copy has the permissions of its file (`GET /media/{id}/download/?size=small`)
  and goes with it when it is deleted.

On the same copy and connection the first screen now takes 1.2 seconds and
0.8 MB, and the next page opens in 0.24.

## Alternatives

- Making them when they are asked for. The first person to open a trip would
  wait for all of them, on the processes that answer everything else.
- Making them in the browser before upload. It does nothing for the photos that
  are there, and sends three files over a phone's connection.
- An image service or a CDN. Another provider that sees private photos, and
  another bill.
- ffmpeg on the server, for videos. A large addition to the image, for one
  picture that a phone has drawn already.

## Consequences

- Storage grows by about 1 MB for a 7 MB photo, less for smaller ones. It is
  not counted towards an allowance.
- The first run reads every photo once: about half a second of processor time
  each, and with S3 one download each.
- A video nobody with edit rights has opened on a browser that can play it still
  shows itself.
- The Privacy Policy says that the copies exist (section 3.4).
