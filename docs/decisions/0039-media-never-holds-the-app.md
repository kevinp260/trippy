# 0039 — Photos and videos never hold up the rest of the app

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

Kevin uploaded a video and the app stopped answering until it had loaded; pages
opened slowly or without their data after looking at Memories. He suspected the
server's workers, or a cache on the phone that had grown too big.

It was reproduced with the real frontend behind nginx, a stand-in for Django
with gunicorn's rules (three processes, one request each), 14 photos of 7 MB,
one 90 MB video and a 30 Mbit/s connection. From Memories to Now, the plan took
7 to 9 seconds. Without media it took 0.9.

- **The workers were one cause.** Gunicorn ran three processes that each do one
  thing at a time, and photos and videos pass through them. One video held one
  of the three for over nine seconds.
- **The browser was the other.** Taking a photo off the page does not stop its
  download. Thirty more megabytes came in after leaving Memories, and the next
  page's data waited behind them. More threads alone still left 6.5 seconds.
- **A video was always sent whole**, because the server ignored `Range`. A phone
  writes a video's index at its end, so not even the first frame could show
  before the last byte. With object storage, django-storages also fetched the
  whole file before it sent the first byte.
- **Every read was sent twice.** Next answered addresses that end in a slash
  with a redirect to the one without.
- **Every request about a trip got slower with each photo.** Plans, photos and
  people were counted in one join, which multiplies them. In PostgreSQL, with
  the same query written by hand: 12 trips of 50 plans and 500 photos took
  250 ms, and 2 ms counted apart.
- **The cache was not a cause.** A lookup takes 0.6 ms with 3 MB in it and with
  120 MB. It did keep the JavaScript of every build it had seen.

## Decision

- Gunicorn runs threads: 3 processes of 8 (`GUNICORN_WORKERS`,
  `GUNICORN_THREADS`). `keepalive` is longer than the proxy's, so the proxy
  never reuses a connection that is closing.
- A file is sent by `apps/attachments/downloads.py`, after the same access check
  as before. It answers `Range`, names the bytes with an `ETag`, and reads from
  storage only what it sends.
- Leaving a page cancels its photos and videos: `useMediaSource` in the kit
  takes the address off the element, and the proxy passes the cancel on to
  Django. Only reads are cancelled, never a change.
- The proxy answers with or without a slash, keeps a file's length, and says 502
  when Django does not answer.
- A read gives up after 30 seconds and says so. It is asked once more by itself
  after a dropped connection or a 502, 503 or 504.
- Trip counts are subqueries, each by itself.
- The offline copy asks for two things at a time, at low priority, and removes
  JavaScript that is over 30 days old and no longer used.

## Alternatives

- **Nginx sends the files itself** (`X-Accel-Redirect`). It is the fastest, but
  nginx runs on the host and would need to read Docker's volume, and it does
  nothing when files are in object storage. Worth it only if threads run out.
- **A second backend container for media.** It keeps media fully apart, for the
  memory of another Django on a server that has none to spare.
- **More processes.** Each costs as much memory as the first.
- **Links straight to the bucket.** They would work without signing in for as
  long as they live (0008).

## Consequences

- 24 requests at once instead of 3, for little more memory. Each may hold a
  database connection while it runs; PostgreSQL allows 100.
- A video starts after a few small requests instead of one long one, and can be
  moved through.
- Code in the backend can run in several threads of one process, so nothing may
  be kept in a module that belongs to one request.
