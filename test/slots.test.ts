import assert from "node:assert/strict";
import { test } from "node:test";

import { freeStarts, slotsFor } from "../src/slots.ts";
import { zonedToDate } from "../src/time.ts";

test("a 60-minute visit fits only where nothing overlaps", () => {
  const busy = [{ start: 11 * 60, end: 12 * 60 }];
  const starts = freeStarts(10 * 60, 13 * 60, 60, busy, 30);
  assert.deepEqual(starts, [600, 720]); // 10:00 and 12:00; 10:30 would run into 11:00
});

test("back-to-back is allowed, the end is exclusive", () => {
  assert.ok(freeStarts(600, 720, 60, [{ start: 660, end: 720 }], 15).includes(600));
});

test("notice limit snaps to the step grid", () => {
  assert.deepEqual(freeStarts(600, 720, 30, [], 15, 607), [615, 630, 645, 660, 675, 690]);
});

test("'any master' merges the masters and remembers who is free", () => {
  // 2026-12-02 is a Wednesday: Ana works 10-19, Victoria 11-20
  const busy: Record<string, { start: number; end: number }[]> = { ana: [{ start: 600, end: 1140 }], victoria: [] };
  const slots = slotsFor({ serviceId: "cut-m", masterId: "any", day: "2026-12-02", busyFor: (m) => busy[m] ?? [], today: { day: "2026-12-01", minutes: 0 } });
  assert.deepEqual(slots.get(660), ["victoria"]);
  assert.equal(slots.has(600), false); // Ana is fully booked, Victoria starts at 11
});

test("no slots in the past or on a day off", () => {
  const q = { serviceId: "mani", masterId: "irina", busyFor: () => [], today: { day: "2026-12-02", minutes: 0 } };
  assert.equal(slotsFor({ ...q, day: "2026-12-01" }).size, 0);
  assert.equal(slotsFor({ ...q, day: "2026-12-07" }).size, 0); // Monday, Irina doesn't work
});

test("wall clock to instant across the DST change in Chișinău", () => {
  assert.equal(zonedToDate("2026-07-01", 600, "Europe/Chisinau").toISOString(), "2026-07-01T07:00:00.000Z");
  assert.equal(zonedToDate("2026-12-01", 600, "Europe/Chisinau").toISOString(), "2026-12-01T08:00:00.000Z");
});
