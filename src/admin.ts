import { timingSafeEqual } from "node:crypto";

import { Hono } from "hono";
import { deleteCookie, getCookie, getSignedCookie, setCookie, setSignedCookie } from "hono/cookie";
import { html, raw } from "hono/html";

import type { Db, Status } from "./db.ts";
import { fmtDay } from "./i18n.ts";
import { masterById, masters, salon, serviceById } from "./salon.ts";
import { workingHours } from "./slots.ts";
import { addDays, fmtTime, nowIn, toMinutes } from "./time.ts";

const DAY_START = 8 * 60;
const DAY_END = 21 * 60;
const PX_PER_MIN = 1.1;

interface ScheduleOptions {
  db: Db;
  onCancelledBySalon?: (bookingId: number) => Promise<void>;
}

interface Options extends ScheduleOptions {
  password: string;
  secret: string;
}

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export function createAdmin({ db, password, secret, onCancelledBySalon }: Options) {
  const app = new Hono();

  app.get("/login", (c) => {
    const lang = panelLang(c, getCookie(c, "lang"));
    return c.html(page("Login", loginForm(c.req.query("e") !== undefined, lang), lang));
  });

  // language switch for the panel, remembered in a cookie
  app.get("/lang/:to", (c) => {
    const to = c.req.param("to") === "en" ? "en" : "ro";
    setCookie(c, "lang", to, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "Lax" });
    return c.redirect(c.req.header("referer") ?? "/");
  });

  app.post("/login", async (c) => {
    const form = await c.req.parseBody();
    if (!same(String(form.password ?? ""), password)) return c.redirect("/login?e");
    await setSignedCookie(c, "s", "admin", secret, { httpOnly: true, sameSite: "Strict", path: "/", maxAge: 60 * 60 * 12 });
    return c.redirect("/");
  });

  app.post("/logout", (c) => {
    deleteCookie(c, "s", { path: "/" });
    return c.redirect("/login");
  });

  app.use("*", async (c, next) => {
    if ((await getSignedCookie(c, secret, "s")) !== "admin") return c.redirect("/login");
    await next();
  });

  return app.route("/", createSchedule({ db, onCancelledBySalon }));
}

export function createSchedule({ db, onCancelledBySalon }: ScheduleOptions) {
  const app = new Hono();

  app.get("/", (c) => {
    const today = nowIn(salon.timezone).day;
    const day = /^\d{4}-\d\d-\d\d$/.test(c.req.query("day") ?? "") ? c.req.query("day")! : today;
    const lang = panelLang(c, getCookie(c, "lang"));
    return c.html(page(`${salon.name} · ${fmtDay(day, lang)}`, dayView(db, day, today, lang), lang));
  });

  app.post("/bookings/:id/status", async (c) => {
    const id = Number(c.req.param("id"));
    const status = String((await c.req.parseBody()).status) as Status;
    const b = db.booking(id);
    if (b && ["done", "no_show", "cancelled", "active"].includes(status)) {
      db.setStatus(id, status);
      if (status === "cancelled" && b.status === "active") await onCancelledBySalon?.(id);
    }
    return c.redirect(`/?day=${b?.day ?? ""}`);
  });

  app.post("/blocks", async (c) => {
    const f = await c.req.parseBody();
    const day = String(f.day);
    const start = toMinutes(String(f.from));
    const end = toMinutes(String(f.to));
    if (masterById(String(f.master)) && end > start) db.addBlock(String(f.master), day, start, end, String(f.note ?? ""));
    return c.redirect(`/?day=${day}`);
  });

  app.post("/blocks/:id/delete", async (c) => {
    db.removeBlock(Number(c.req.param("id")));
    return c.redirect(`/?day=${(await c.req.parseBody()).day}`);
  });

  return app;
}

// ---- views --------------------------------------------------------------------------------------

type PanelLang = "ro" | "en";

const P = {
  ro: {
    status: { active: "programat", done: "a venit", no_show: "n-a venit", cancelled: "anulat" } as Record<Status, string>,
    prev: "ziua precedentă", next: "ziua următoare", today: "azi", visits: "vizite", estimated: "lei estimat",
    week: (b: number, c: number, n: number) => `7 zile: ${b} vizite, ${c} anulări, ${n} neveniri`, logout: "Ieșire",
    dayOff: "liber", blocked: "blocat", remove: "Șterge", noPhone: "fără telefon", came: "A venit", noShow: "N-a venit", cancel: "Anulează",
    block: "Blochează timp", blockPh: "pauză, curs, concediu…", add: "Adaugă", password: "Parola", wrong: "Parolă greșită.", enter: "Intră", other: "EN",
  },
  en: {
    status: { active: "booked", done: "came", no_show: "no-show", cancelled: "cancelled" } as Record<Status, string>,
    prev: "previous day", next: "next day", today: "today", visits: "visits", estimated: "lei expected",
    week: (b: number, c: number, n: number) => `7 days: ${b} visit${b === 1 ? "" : "s"}, ${c} cancellation${c === 1 ? "" : "s"}, ${n} no-show${n === 1 ? "" : "s"}`, logout: "Sign out",
    dayOff: "day off", blocked: "blocked", remove: "Remove", noPhone: "no phone", came: "Came", noShow: "No-show", cancel: "Cancel",
    block: "Block time", blockPh: "break, training, holiday…", add: "Add", password: "Password", wrong: "Wrong password.", enter: "Sign in", other: "RO",
  },
};
const panelLang = (c: { req: { header: (n: string) => string | undefined } }, cookie?: string): PanelLang =>
  cookie === "en" || cookie === "ro" ? cookie : /^(ro|ru)/i.test(c.req.header("accept-language") ?? "") ? "ro" : "en";

function dayView(db: Db, day: string, today: string, lang: PanelLang) {
  const L = P[lang];
  const bookings = db.day(day);
  const blocks = db.blocksOn(day);
  const weekFrom = addDays(day, -6);
  const st = db.stats(weekFrom, day);
  const revenue = bookings.filter((b) => b.status !== "cancelled" && b.status !== "no_show")
    .reduce((sum, b) => sum + (serviceById(b.service_id)?.price ?? 0), 0);
  const top = (min: number) => (min - DAY_START) * PX_PER_MIN;
  const hours = [];
  for (let m = DAY_START; m <= DAY_END; m += 60) hours.push(m);

  return html`
  <header class="bar">
    <a class="nav" href="/?day=${addDays(day, -1)}" aria-label="${L.prev}">‹</a>
    <form method="get" action="/" class="pick"><input type="date" name="day" value="${day}" onchange="this.form.submit()"></form>
    <a class="nav" href="/?day=${addDays(day, 1)}" aria-label="${L.next}">›</a>
    ${day !== today ? html`<a class="today" href="/">${L.today}</a>` : ""}
    <div class="sum">
      <span><b>${bookings.filter((b) => b.status !== "cancelled").length}</b> ${L.visits}</span>
      <span><b>${revenue.toLocaleString(lang === "ro" ? "ro-RO" : "en-GB")}</b> ${L.estimated}</span>
      <span title="${fmtDay(weekFrom, lang)} – ${fmtDay(day, lang)}">${L.week(st.booked, st.cancelled, st.no_show)}</span>
    </div>
    <a class="ghost" href="/lang/${L.other.toLowerCase()}">${L.other}</a>
    <form method="post" action="/logout"><button class="ghost">${L.logout}</button></form>
  </header>

  <main class="grid" style="--cols:${masters.length}">
    <div class="axis">
      ${hours.map((m) => html`<div class="tick" style="top:${top(m)}px">${fmtTime(m)}</div>`)}
    </div>
    ${masters.map((m) => {
      const wh = workingHours(m, day);
      return html`
      <section class="col">
        <h2>${m.name} <small>${m.role[lang]}</small></h2>
        <div class="lane" style="height:${(DAY_END - DAY_START) * PX_PER_MIN}px">
          ${wh ? html`
            <div class="off" style="top:0;height:${top(wh.start)}px"></div>
            <div class="off" style="top:${top(wh.end)}px;bottom:0"></div>` : html`<div class="off whole">${L.dayOff}</div>`}
          ${blocks.filter((b) => b.master_id === m.id).map((b) => html`
            <div class="block" style="top:${top(b.start_min)}px;height:${(b.end_min - b.start_min) * PX_PER_MIN}px">
              ${b.note ?? L.blocked}
              <form method="post" action="/blocks/${b.id}/delete"><input type="hidden" name="day" value="${day}"><button title="${L.remove}">×</button></form>
            </div>`)}
          ${bookings.filter((b) => b.master_id === m.id).map((b) => {
            const s = serviceById(b.service_id);
            return html`
            <details class="visit s-${b.status}" style="top:${top(b.start_min)}px;min-height:${(b.end_min - b.start_min) * PX_PER_MIN}px">
              <summary><time>${fmtTime(b.start_min)}–${fmtTime(b.end_min)}</time> ${s?.name[lang]}<br><span>${b.client_name}</span></summary>
              <div class="more">
                ${b.client_phone ? html`<a href="tel:${b.client_phone}">${b.client_phone}</a>` : L.noPhone}
                · ${s?.price} lei · ${L.status[b.status]}
                <form method="post" action="/bookings/${b.id}/status" class="acts">
                  <button name="status" value="done">${L.came}</button>
                  <button name="status" value="no_show">${L.noShow}</button>
                  <button name="status" value="cancelled" class="danger">${L.cancel}</button>
                </form>
              </div>
            </details>`;
          })}
        </div>
      </section>`;
    })}
  </main>

  <form method="post" action="/blocks" class="addblock">
    <h3>${L.block}</h3>
    <input type="hidden" name="day" value="${day}">
    <select name="master">${masters.map((m) => html`<option value="${m.id}">${m.name}</option>`)}</select>
    <input type="time" name="from" value="13:00" step="900"> – <input type="time" name="to" value="14:00" step="900">
    <input name="note" placeholder="${L.blockPh}" maxlength="40">
    <button>${L.add}</button>
  </form>`;
}

function loginForm(error: boolean, lang: PanelLang) {
  const L = P[lang];
  return html`
  <form method="post" action="/login" class="login">
    <h1>${salon.name}</h1>
    <label>${L.password}<input type="password" name="password" autofocus required></label>
    ${error ? html`<p class="err">${L.wrong}</p>` : ""}
    <button>${L.enter}</button>
  </form>`;
}

function page(title: string, body: unknown, lang: PanelLang = "ro") {
  return html`<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>${raw(CSS)}</style></head><body>${body}</body></html>`;
}

const CSS = `
:root{--ink:#1f1d1a;--muted:#6f6a62;--line:#e4dfd6;--paper:#faf8f4;--card:#fff;--accent:#8a4b3c;--ok:#3f6b4f;--bad:#a23b2c}
*{box-sizing:border-box}body{margin:0;font:15px/1.45 ui-sans-serif,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:var(--paper)}
button{font:inherit;cursor:pointer;border:1px solid var(--line);background:var(--card);border-radius:6px;padding:.3em .7em}
.bar{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;padding:.8rem 1.2rem;border-bottom:1px solid var(--line);background:var(--card);position:sticky;top:0;z-index:5}
.nav{font-size:1.4rem;text-decoration:none;color:var(--ink);padding:0 .4rem}.pick input{font:inherit;padding:.25em .4em;border:1px solid var(--line);border-radius:6px}
.today{color:var(--accent)}.sum{display:flex;gap:1.2rem;margin-left:auto;color:var(--muted);flex-wrap:wrap}.sum b{color:var(--ink)}.ghost{border:0;color:var(--muted)}
.grid{display:grid;grid-template-columns:3.2rem repeat(var(--cols),minmax(11rem,1fr));gap:0 .6rem;padding:1rem 1.2rem;overflow-x:auto}
.axis{position:relative;margin-top:2.6rem}.tick{position:absolute;font-size:.75rem;color:var(--muted);transform:translateY(-.6em)}
.col h2{font-size:1rem;margin:0 0 .6rem;height:2rem}.col h2 small{font-weight:400;color:var(--muted)}
.lane{position:relative;background:repeating-linear-gradient(var(--card) 0 calc(66px - 1px),var(--line) calc(66px - 1px) 66px);border:1px solid var(--line);border-radius:8px}
.off{position:absolute;left:0;right:0;background:#f1ede6}.off.whole{inset:0;display:grid;place-items:center;color:var(--muted)}
.visit,.block{position:absolute;left:4px;right:4px;border-radius:6px;padding:.3rem .5rem;font-size:.85rem;overflow:hidden}
.visit{background:#f6ebe7;border-left:3px solid var(--accent)}.visit[open]{z-index:3;box-shadow:0 4px 14px rgba(0,0,0,.12);overflow:visible;background:#fff}
.visit summary{list-style:none;cursor:pointer}.visit summary span{color:var(--muted)}.visit time{font-variant-numeric:tabular-nums;font-weight:600}
.s-done{background:#e9f1ec;border-color:var(--ok)}.s-no_show{background:#f7e4e1;border-color:var(--bad);opacity:.8}
.more{margin-top:.4rem}.more a{color:var(--accent)}.acts{display:flex;gap:.3rem;flex-wrap:wrap;margin-top:.4rem}.acts button{font-size:.8rem}.danger{color:var(--bad)}
.block{background:repeating-linear-gradient(45deg,#eee9e0 0 6px,#e6e0d5 6px 12px);color:var(--muted);display:flex;justify-content:space-between}
.block form button{border:0;background:none;padding:0 .2rem}
.addblock{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;padding:0 1.2rem 2rem}.addblock h3{margin:0 .5rem 0 0;font-size:1rem}
.addblock input,.addblock select{font:inherit;padding:.25em .4em;border:1px solid var(--line);border-radius:6px}
.login{max-width:20rem;margin:18vh auto;display:grid;gap:.8rem;background:var(--card);padding:2rem;border:1px solid var(--line);border-radius:10px}
.login h1{margin:0;font-size:1.3rem}.login label{display:grid;gap:.3rem}.login input{font:inherit;padding:.5em;border:1px solid var(--line);border-radius:6px}
.login button{background:var(--ink);color:#fff;border:0;padding:.6em}.err{color:var(--bad);margin:0}
`;
