# 0035 — Memories shows photos, and uploads without asking

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

Memories showed cards: one photo a row on a phone, each with its name, place,
time, author and a menu. Fourteen photos were nearly eight screens, and tools
came before the first. Adding photos opened a tray with a title, a place and a
size for each file, ten at most.

## Decision

- **A wall of photos by day**, edge to edge on a phone (`Mosaic`). What one is
  called, where and when, who added it, editing and deleting are in the viewer.
  A swipe goes to the next one. The list view is gone.
- **Two buttons in the heading**, Add photos and the camera. Trips are chips
  under it: the ones that have begun or hold something. Places are a filter in a
  sheet, there only when photos have more than one.
- **Picking is adding.** Files go to the queue as they are read, with no limit
  on how many. The day comes from the file. The place is still suggested from
  the plan, once a day, on the day itself (0026).
- **The size is asked once**, with the first photo, showing what that photo
  comes to at each size. The answer stays on the device (`photo-size.tsx`) and
  is changed under Account. It is asked again when the originals picked do not
  fit in what is left. Nothing is made smaller without that answer.

## Alternatives

- Keeping the size on the account. It needs a field on the server, and a laptop
  and a phone may well want different answers.
- Choosing Balanced for everyone. Losing the original cannot be undone, so it
  is not chosen silently.

## Consequences

- A title is given after uploading, from the viewer.
- With a smaller size, the space needed is not known before each photo is
  encoded. The server refuses one that does not fit, and the queue says so.
- The API has no small versions of photos, so the wall loads the stored files,
  as the cards did. They load as they come into view. Small versions made on the
  server are the next thing worth doing here.
- All of a trip's photos load. Before, only the newest hundred did.
