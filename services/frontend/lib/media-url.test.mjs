// Run with `npm test`. Node reads the TypeScript by itself.
import assert from "node:assert/strict";
import { test } from "node:test";

import { tripCover } from "./media-url.ts";

test("a picked photo is the cover, in the size that was asked for", () => {
  assert.equal(tripCover({ cover_media: "abc", cover_image: "/media/old.webp" }, "small"), "/api/proxy/media/abc/download/?size=small");
});

test("without one the uploaded picture stands, or nothing", () => {
  assert.equal(tripCover({ cover_media: null, cover_image: "/media/old.webp" }, "screen"), "/media/old.webp");
  assert.equal(tripCover({ cover_media: null, cover_image: null }, "screen"), null);
});
