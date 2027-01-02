# 0044 — People can pick a trip's cover

- **Status:** Accepted
- **Date:** 2027-01-02

## Context

A finished trip opens on its first wide photo (0034). That is a guess, and often
not the photo somebody would choose. `Trip.cover_image` can hold an uploaded
picture, but no screen ever set it, and where files are kept on the server
itself nothing serves its address, because media is private (0008).

## Decision

- **The cover is one of the trip's own photos**, kept as `Trip.cover_media`, a
  link to the memory. Nothing is copied or uploaded again.
- **Two ways to it:** "Cover photo" in the trip's settings (`?open=cover`) shows
  its photos to tap one, and an open photo has "Use as trip cover" among its
  actions.
- **Whoever may edit the trip may pick**, like its name and dates. It is the
  trip's cover, so everybody on it sees the same one.
- **A picked cover shows wherever the trip has a picture:** at the top of its
  page, in the list of trips and in Find. Before the trip it takes the place of
  the globe. While the trip is on it stays behind the title and takes no room,
  because what is next comes first (0027).
- **Without one nothing changes:** the first wide photo on a finished trip, the
  small map in the lists. "Let Trippy choose" goes back to that, and so does
  deleting the photo.

## Alternatives

- Uploading a separate cover into `cover_image`. A second copy of a photo that
  is mostly there already, outside the storage allowance, and it needs an
  endpoint of its own to be private.
- Writing down the photo Trippy chooses, so that every trip has one. Then
  nobody could tell a choice from a guess, and a better photo added later would
  not become the cover.
- Videos as covers. They would have to play, or show a picture that may not
  have been made yet (0041).
- Choosing which part of the photo shows. Worth it if covers turn out to be cut
  badly.

## Consequences

- One empty column is added (`trips` 0008). `cover_image` stays as it is, behind
  the picked photo.
- The lists ask for the photo's `small` copy and the page for `screen`, without
  knowing which exist. For one that is missing the server sends the file itself.
- Offline, a cover shows only if the browser still has it. Memories are not kept
  on the device (0024).
