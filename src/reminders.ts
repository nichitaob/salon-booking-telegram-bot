import type { Api } from "grammy";

import type { Db } from "./db.ts";
import { fmtDay, t } from "./i18n.ts";
import { salon, serviceById } from "./salon.ts";
import { addDays, fmtTime, nowIn, zonedToDate } from "./time.ts";

const HOUR = 3600_000;

/** One pass: send what is due. Runs every minute; each reminder is marked so it goes out once. */
export async function sendDueReminders(db: Db, api: Pick<Api, "sendMessage">, now = new Date()) {
  const { day: today } = nowIn(salon.timezone, now);
  const tomorrow = addDays(today, 1);
  let sent = 0;

  for (const tag of ["24h", "2h"] as const) {
    for (const b of db.dueForReminder(tag, today, tomorrow)) {
      const left = zonedToDate(b.day, b.start_min, salon.timezone).getTime() - now.getTime();
      if (left <= 0) continue;
      const s = t(b.lang);
      const service = serviceById(b.service_id)?.name[b.lang as "ro"] ?? "";
      const at = fmtTime(b.start_min);
      let text: string | null = null;

      if (tag === "24h") {
        if (left > 24 * HOUR) continue;
        // booked this morning for tonight: "tomorrow" would be wrong, the 2 h reminder covers it
        if (b.day === tomorrow && left > 3 * HOUR) text = s.remind24(`${fmtDay(b.day, b.lang)}, ${at}`, service);
      } else {
        if (left > 2 * HOUR) continue;
        if (left > 20 * 60_000) text = s.remind2(at, service);
      }

      if (text) {
        try {
          await api.sendMessage(b.tg_id, text);
          sent++;
        } catch (e) {
          console.error(`reminder ${tag} for #${b.id} failed:`, e); // blocked the bot, most likely
        }
      }
      db.markReminded(b.id, tag);
    }
  }
  return sent;
}

export function startReminders(db: Db, api: Api) {
  const tick = () => sendDueReminders(db, api).catch((e) => console.error("reminders:", e));
  tick();
  return setInterval(tick, 60_000);
}
