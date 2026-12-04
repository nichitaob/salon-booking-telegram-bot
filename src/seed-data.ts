// Fills the database with a believable week so the admin panel has something to show.
// Sample clients; tg ids are negative so they can never collide with real Telegram users.

import { Taken, type Db } from "./db.ts";
import { masters, salon, services } from "./salon.ts";
import { slotsFor, workingHours } from "./slots.ts";
import { addDays, nowIn } from "./time.ts";

const names = ["Elena Rusu", "Mariana Ceban", "Olga Popescu", "Natalia Lungu", "Cristina Munteanu", "Alina Cojocaru",
  "Svetlana Moraru", "Doina Țurcanu", "Irina Bogdan", "Victor Sârbu", "Andrei Rotaru", "Tatiana Grosu"];

export function seedSampleData(db: Db) {
  const today = nowIn(salon.timezone);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  const clients = names.map((n, i) => {
    const c = db.upsertClient(-(1000 + i), n, i % 3 === 0 ? "ru" : "ro");
    db.setPhone(c.tg_id, `+373 69 000 ${String(Math.floor(rnd() * 900) + 100)}`);
    return c;
  });

  let made = 0;
  for (let d = -6; d <= 6; d++) {
    const day = addDays(today.day, d);
    for (const m of masters) {
      const own = services.filter((x) => x.masters.includes(m.id));
      for (let k = 0; k < 7; k++) {
        const s = own[Math.floor(rnd() * own.length)];
        const free = [...slotsFor({ serviceId: s.id, masterId: m.id, day, busyFor: (id, dd) => db.busy(id, dd), today: { day: addDays(today.day, -30), minutes: 0 } }).keys()];
        if (!free.length || rnd() < 0.25) continue;
        const start = free[Math.floor(rnd() * free.length)];
        try {
          const id = db.book(clients[Math.floor(rnd() * clients.length)].id, m.id, s.id, day, start, start + s.minutes);
          made++;
          if (d < 0) db.setStatus(id, rnd() < 0.08 ? "no_show" : "done");
          else if (rnd() < 0.07) db.setStatus(id, "cancelled");
        } catch (e) {
          if (!(e instanceof Taken)) throw e;
        }
      }
    }
  }
  // a lunch break on the next day Ana works, where it doesn't clash with a visit
  const ana = masters.find((m) => m.id === "ana")!;
  for (let d = 0; d < 7; d++) {
    const day = addDays(today.day, d);
    const clash = db.busy("ana", day).some((b) => b.start < 14 * 60 && 13 * 60 < b.end);
    if (workingHours(ana, day) && !clash) {
      db.addBlock("ana", day, 13 * 60, 14 * 60, "pauză de prânz");
      break;
    }
  }
  return made;
}
