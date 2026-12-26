// Run with `npm test`. Node reads the TypeScript by itself.
import assert from "node:assert/strict";
import { test } from "node:test";

import { formatRequestError } from "./request-error.ts";

const answered = (status, message) => Object.assign(new Error(message), { status });
const FALLBACK = "Unable to load your trips.";

test("no browser's words for a dropped connection reach the page", () => {
  for (const words of ["Failed to fetch", "NetworkError when attempting to fetch resource.", "Load failed"]) {
    assert.match(formatRequestError(new TypeError(words), FALLBACK), /could not be reached/);
  }
});

test("a mistake in the code is not blamed on the connection", () => {
  assert.equal(formatRequestError(new TypeError("x is undefined"), FALLBACK), FALLBACK);
});

test("a fault of the server is said as one, and its answers are passed on", () => {
  assert.match(formatRequestError(answered(500, "Server Error"), FALLBACK), /went wrong at Trippy/);
  assert.equal(formatRequestError(answered(400, "Request failed."), FALLBACK), FALLBACK);
  assert.equal(formatRequestError(answered(502, "Trippy did not answer. Try again in a moment."), FALLBACK), "Trippy did not answer. Try again in a moment.");
  assert.equal(formatRequestError(answered(400, "End is before the start."), FALLBACK), "End is before the start.");
});
