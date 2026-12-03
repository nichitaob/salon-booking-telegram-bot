import { serve } from "@hono/node-server";

import { createAdmin } from "./admin.ts";
import { createBot } from "./bot.ts";
import { Db } from "./db.ts";
import { fmtDay, t } from "./i18n.ts";
import { startReminders } from "./reminders.ts";
import { salon } from "./salon.ts";
import { fmtTime } from "./time.ts";

const env = process.env;
const db = new Db(env.DB_PATH ?? "data/salon.db");
const port = Number(env.PORT ?? 3000);

if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) {
  console.error("Set ADMIN_PASSWORD and SESSION_SECRET (see .env.example).");
  process.exit(1);
}

let bot: ReturnType<typeof createBot> | undefined;
if (env.BOT_TOKEN) {
  bot = createBot(env.BOT_TOKEN, db, env.ADMIN_CHAT_ID);
  startReminders(db, bot.bot.api);
  bot.bot.start({ onStart: (me) => console.log(`bot @${me.username} is running`) });
} else {
  console.warn("No BOT_TOKEN: starting the admin panel only.");
}

const admin = createAdmin({
  db,
  password: env.ADMIN_PASSWORD,
  secret: env.SESSION_SECRET,
  async onCancelledBySalon(id) {
    const b = db.booking(id);
    if (!b || !bot) return;
    const when = `${fmtDay(b.day, b.lang)}, ${fmtTime(b.start_min)}`;
    await bot.bot.api.sendMessage(b.tg_id, t(b.lang).cancelledBySalon(when, salon.phone)).catch(() => {});
  },
});

serve({ fetch: admin.fetch, port, hostname: env.HOST ?? "127.0.0.1" }, () =>
  console.log(`admin panel on http://localhost:${port}`),
);

const stop = async () => {
  await bot?.bot.stop();
  process.exit(0);
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
