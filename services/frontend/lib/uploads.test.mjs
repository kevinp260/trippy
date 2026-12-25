// Run with `npm test`. Node reads the TypeScript by itself.
import assert from "node:assert/strict";
import { test } from "node:test";

import { isCrossSiteWrite } from "./server/same-site.ts";
import { stillLength, stillPhoto } from "./still-photo.ts";
import { tooLarge, uploadProblem } from "./upload-problem.ts";

const ascii = (value) => [...value].map((letter) => letter.charCodeAt(0));
const segment = (marker, data) => [0xff, marker, (data.length + 2) >> 8, (data.length + 2) & 255, ...data];
/** A JPEG with a thumbnail in its header, two scans, an escaped FF and a restart. */
const picture = [
  0xff, 0xd8,
  ...segment(0xe1, [...ascii("Exif\0\0"), 0xff, 0xd8, 0xff, 0xd9, ...ascii("ftyp")]),
  ...segment(0xda, [1, 2, 3]), 10, 0xff, 0x00, 20, 0xff, 0xd3, 30, ...ascii("ftyp"),
  ...segment(0xda, [4, 5]), 40, 50,
  0xff, 0xd9,
];
const video = [0, 0, 0, 24, ...ascii("ftypmp42"), 0, 0, 0, 0, ...ascii("isommp42"), 9, 9, 9, 9];
const kept = (bytes) => stillLength(Uint8Array.from(bytes));

test("a photo without a video stays whole", () => {
  assert.equal(kept(picture), picture.length);
  assert.equal(kept([...picture, 1, 2, 3]), picture.length + 3);
});

test("the video of a motion photo is left out", () => {
  assert.equal(kept([...picture, ...video]), picture.length);
});

test("Samsung's label goes with its video", () => {
  assert.equal(kept([...picture, 0, 0, 0x30, 0x0a, 16, 0, 0, 0, ...ascii("MotionPhoto_Data"), ...video, ...ascii("SEFT")]), picture.length);
});

test("an HDR layer between the picture and the video is kept", () => {
  assert.equal(kept([...picture, ...picture, ...video]), picture.length * 2);
});

test("anything that is not a whole JPEG is left alone", () => {
  for (const bytes of [video, picture.slice(0, -2), [0xff, 0xd8], []]) assert.equal(kept(bytes), bytes.length);
});

test("a motion photo becomes a smaller file with the same name and date", async () => {
  const file = new File([Uint8Array.from([...picture, ...video])], "1000053360.jpg", { type: "image/jpeg", lastModified: 5 });
  const still = await stillPhoto(file);
  assert.deepEqual([still.size, still.name, still.type, still.lastModified], [picture.length, "1000053360.jpg", "image/jpeg", 5]);
  const clip = new File([Uint8Array.from(video)], "a.mp4", { type: "video/mp4" });
  assert.equal(await stillPhoto(clip), clip);
});

test("a file over the limit is told before it is sent", () => {
  assert.equal(tooLarge(100 * 1024 * 1024), null);
  assert.equal(tooLarge(143 * 1024 * 1024), "It is 143 MB. Trippy takes files up to 100 MB.");
});

test("a failed upload says what happened", () => {
  const says = (status, message) => uploadProblem({ status, message }, 60 * 1024 * 1024);
  assert.match(uploadProblem(new TypeError("Failed to fetch"), 1), /connection dropped/);
  assert.match(says(413, "Request failed."), /60 MB, more than the server takes/);
  assert.match(says(502, "Request failed."), /server could not take it/);
  assert.match(says(400, "File: A media file is required."), /did not arrive whole/);
  assert.equal(says(409, "This file needs 60 MB but only 2 MB is left on this trip."), "This file needs 60 MB but only 2 MB is left on this trip.");
  assert.equal(says(400, "File: Unsupported media file extension."), "Unsupported media file extension.");
});

test("another site's page cannot change anything", () => {
  const asks = (method, site) => isCrossSiteWrite({ method, headers: new Headers(site ? { "sec-fetch-site": site } : {}) });
  assert.equal(asks("POST", "cross-site"), true);
  assert.equal(asks("DELETE", "same-site"), true);
  for (const [method, site] of [["POST", "same-origin"], ["POST", "none"], ["POST", null], ["GET", "cross-site"]]) assert.equal(asks(method, site), false);
});
