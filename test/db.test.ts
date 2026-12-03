import assert from "node:assert/strict";
import { test } from "node:test";

import { Db, Taken } from "../src/db.ts";
import { sendDueReminders } from "../src/reminders.ts";
import { zonedToDate } from "../src/time.ts";

test("the second booking of the same time loses", () => {
  const db = new Db(":memory:");
  const a = db.upsertClient(1, "A", "ro");
  const b = db.upsertClient(2, "B", "ru");
  db.book(a.id, "ana", "cut-w", "2026-12-02", 600, 660);
  assert.throws(() => db.book(b.id, "ana", "cut-w", "2026-12-02", 630, 690), Taken);
  db.book(b.id, "ana", "cut-w", "2026-12-02", 660, 720); // right after is fine
});

test("a blocked hour cannot be booked and shows as busy", () => {
  const db = new Db(":memory:");
  const a = db.upsertClient(1, "A", "ro");
  db.addBlock("ana", "2026-12-02", 780, 840, "lunch");
  assert.throws(() => db.book(a.id, "ana", "cut-m", "2026-12-02", 800, 830), Taken);
  assert.equal(db.busy("ana", "2026-12-02").length, 1);
});

test("reminders go out once, in the client's language", async () => {
  const db = new Db(":memory:");
  const c = db.upsertClient(42, "Olga", "ru");
  db.book(c.id, "irina", "mani", "2026-12-03", 600, 690);
  const sent: string[] = [];
  const api = { sendMessage: async (_: unknown, text: string) => { sent.push(text); return {} as never; } };

  const dayBefore = new Date(zonedToDate("2026-12-03", 600, "Europe/Chisinau").getTime() - 20 * 3600_000);
  assert.equal(await sendDueReminders(db, api, dayBefore), 1);
  assert.equal(await sendDueReminders(db, api, dayBefore), 0);
  assert.match(sent[0], /^Напоминаем: завтра/);

  const twoHoursBefore = new Date(zonedToDate("2026-12-03", 600, "Europe/Chisinau").getTime() - 100 * 60_000);
  assert.equal(await sendDueReminders(db, api, twoHoursBefore), 1);
  assert.match(sent[1], /^Через 2 часа/);
});
