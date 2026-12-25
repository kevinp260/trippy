// Run with `npm test`. Node reads the TypeScript by itself.
import assert from "node:assert/strict";
import { test } from "node:test";

import { readPlan } from "./read-plan.ts";

const trip = { today: "2026-12-25", start: "2026-12-22", end: "2026-12-29", day: "2026-12-25" };
const upcoming = { today: "2026-12-25", start: "2027-04-03", end: "2027-04-17" };

/** Each line, and what has to be read from it. The rest is left alone. */
const lines = [
  ["Dinner at Biarritz Sunday 21:00", { type: "restaurant", title: "Dinner at Biarritz", where: "Biarritz", date: "2026-12-27", time: "21:00" }],
  ["Flight to Rome 28 Dec 9:40 AZ77KQ", { type: "flight", to: "Rome", from: "", date: "2026-12-28", time: "09:40", reference: "AZ77KQ" }],
  ["flight MAD-BCN IB3214 26/12 07:15 - 08:35 ref ABCDEF", { type: "flight", from: "MAD", to: "BCN", provider: "IB3214", reference: "ABCDEF", date: "2026-12-26", time: "07:15", endTime: "08:35" }],
  ["Train from Madrid to Barcelona 26 Dec 11:40-14:25", { type: "train", from: "Madrid", to: "Barcelona", time: "11:40", endTime: "14:25" }],
  ["Uber Hostal Plaza Mayor to Atocha 26 Dec 11h15", { type: "transport", from: "Hostal Plaza Mayor", to: "Atocha", time: "11:15" }],
  ["Hotel Urban 27-29 Dec booking 4471.902.118", { type: "hotel", where: "Hotel Urban", date: "2026-12-27", endDate: "2026-12-29", time: "15:00", endTime: "11:00", usualHours: true, reference: "4471.902.118" }],
  ["Airbnb Gracia 2 nights from 27 Dec €240", { type: "hotel", where: "Gracia", endDate: "2026-12-29", cost: "240", currency: "EUR" }],
  ["Concert at Palau tomorrow 8pm 45 EUR", { type: "event", where: "Palau", date: "2026-12-26", time: "20:00", cost: "45", currency: "EUR" }],
  ["Tapas tonight at 9", { type: "restaurant", date: "2026-12-25", time: "21:00" }],
  ["Lunch at 1 at Casa Lucio tomorrow", { where: "Casa Lucio", time: "13:00", date: "2026-12-26" }],
  ["remind me to check in online tomorrow at 10", { type: "reminder", title: "Check in online", where: "", time: "10:00" }],
  ["Museum of 1984 on Dec 28 at 11am", { title: "Museum of 1984", date: "2026-12-28", time: "11:00" }],
];

for (const [line, expected] of lines) {
  test(line, () => {
    const read = readPlan(line, trip);
    for (const [key, value] of Object.entries(expected)) assert.equal(read[key], value, key);
  });
}

test("says nothing about a day or a time that is not there", () => {
  const read = readPlan("Dinner with Ana", upcoming);
  assert.equal(read.date, null);
  assert.equal(read.time, null);
});

test("a weekday is the first one of a trip that has not started", () => {
  assert.equal(readPlan("Sushi Friday 19:00", upcoming).date, "2027-04-09");
});

test("a date without a year lands in the trip", () => {
  assert.equal(readPlan("Ryokan 5 Apr", upcoming).date, "2027-04-05");
});

test("a pasted message keeps its words as notes, not as a name", () => {
  const mail = "Dear Ana, your booking is confirmed. Flight VY1234 from Barcelona to Tirana departs 29 December 2026 at 17:20 and arrives at 19:40. Your booking reference: XK4P2Q. Please arrive two hours early and bring your passport.";
  const read = readPlan(mail, trip);
  assert.deepEqual([read.type, read.provider, read.reference, read.date, read.time, read.endTime], ["flight", "VY1234", "XK4P2Q", "2026-12-29", "17:20", "19:40"]);
  assert.equal(read.title, "Flight");
  assert.equal(read.notes, mail);
});

test("too little to read is nothing", () => {
  assert.equal(readPlan(" a ", trip), null);
});
