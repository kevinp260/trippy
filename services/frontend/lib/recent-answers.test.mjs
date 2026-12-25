import assert from "node:assert/strict";
import test from "node:test";

import { forgetAnswers, recentAnswer, rememberAnswer } from "./recent-answers.ts";

test("gives back the last answer, and nothing after a change", () => {
  rememberAnswer("/trips/globe/", { trips: [1] });
  rememberAnswer("/trips/globe/", { trips: [1, 2] });
  assert.deepEqual(recentAnswer("/trips/globe/"), { trips: [1, 2] });
  assert.equal(recentAnswer("/trips/1/"), null);
  forgetAnswers();
  assert.equal(recentAnswer("/trips/globe/"), null);
});

test("drops the oldest, not the one that was just asked for again", () => {
  forgetAnswers();
  for (let index = 0; index < 40; index += 1) rememberAnswer(`/${index}`, index);
  rememberAnswer("/0", "again");
  rememberAnswer("/new", "new");
  assert.equal(recentAnswer("/0"), "again");
  assert.equal(recentAnswer("/1"), null);
  assert.equal(recentAnswer("/new"), "new");
});
