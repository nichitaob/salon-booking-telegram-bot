import { Db } from "../src/db.ts";
import { fmtDay, t } from "../src/i18n.ts";
import { salon } from "../src/salon.ts";
import { seedSampleData } from "../src/seed-data.ts";
import { fmtTime, nowIn } from "../src/time.ts";
import { createChat } from "./chat.ts";
import { createPanel } from "./panel.ts";
import { initDatabase } from "./sqlite-shim.ts";

const demo = document.getElementById("demo")!;
const status = document.getElementById("status")!;
const history = document.getElementById("history")!;
const keyboard = document.getElementById("keyboard")!;
const languages = document.querySelectorAll<HTMLButtonElement>("#languages button");
const panelHost = document.getElementById("panel")!;

document.getElementById("reset")!.addEventListener("click", () => location.reload());

function run(action: () => Promise<void>) {
  if (demo.getAttribute("aria-busy") === "true") return;
  demo.setAttribute("aria-busy", "true");
  status.hidden = true;
  void action().catch((error: unknown) => {
    console.error(error);
    status.textContent = "This action could not be completed. You can reset the demo to start again.";
    status.hidden = false;
  }).finally(() => {
    demo.setAttribute("aria-busy", "false");
  });
}

async function start() {
  await initDatabase();
  const db = new Db(":memory:");
  seedSampleData(db);

  const chat = createChat(db, history, keyboard, (action) => run(async () => {
    const today = nowIn(salon.timezone).day;
    const before = db.upcomingFor(chat.visitorId, today);
    await action();
    const after = db.upcomingFor(chat.visitorId, today);
    const created = after.find((visit) => !before.some((old) => old.id === visit.id));
    const cancelled = before.find((visit) => !after.some((remaining) => remaining.id === visit.id));
    const changed = created ?? cancelled;
    if (changed) await panel.showDay(changed.day, created?.id);
  }));

  const panel = createPanel(db, panelHost, run, chat.refreshAvailability, async (id) => {
    const visit = db.booking(id);
    if (visit?.tg_id !== chat.visitorId) return;
    const lang = db.client(chat.visitorId)!.lang;
    const when = `${fmtDay(visit.day, lang)}, ${fmtTime(visit.start_min)}`;
    chat.salonCancelled(t(lang).cancelledBySalon(when, salon.phone));
  });

  await Promise.all([chat.start(), panel.start()]);
  for (const language of languages) {
    language.addEventListener("click", () => run(async () => {
      await chat.setLanguage(language.lang);
      history.lang = keyboard.lang = language.lang;
      for (const option of languages) option.setAttribute("aria-pressed", String(option === language));
    }));
  }
  status.hidden = true;
  demo.setAttribute("aria-busy", "false");
}

void start().catch((error: unknown) => {
  console.error(error);
  status.textContent = "The demo could not start. Reload the page to try again.";
});
