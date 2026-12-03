import { Bot, GrammyError, InlineKeyboard, Keyboard, type Context } from "grammy";

import { Taken, type Db } from "./db.ts";
import { fmtDay, guessLang, t } from "./i18n.ts";
import { masterById, salon, serviceById, services } from "./salon.ts";
import { slotsFor, workingHours } from "./slots.ts";
import { addDays, fmtTime, nowIn, zonedToDate } from "./time.ts";

interface Draft {
  serviceId?: string;
  masterId?: string; // a master id or "any"
  day?: string;
  start?: number;
}

// Half-finished bookings only. Losing them on restart costs the client two taps, so memory is fine.
const drafts = new Map<number, Draft>();

const today = () => nowIn(salon.timezone);
const when = (day: string, start: number, lang: string) => `${fmtDay(day, lang)}, ${fmtTime(start)}`;

export function createBot(token: string, db: Db, adminChat?: string) {
  const bot = new Bot(token);

  const lang = (ctx: Context) => db.client(ctx.from!.id)?.lang ?? guessLang(ctx.from?.language_code);
  const menu = (l: string) => {
    const s = t(l);
    return new Keyboard().text(s.menuBook).text(s.menuMine).row().text(s.menuPrices).text(s.menuContacts).resized();
  };
  const both = (key: "menuBook" | "menuMine" | "menuPrices" | "menuContacts") => [t("ro")[key], t("ru")[key], t("en")[key]];

  bot.command("start", async (ctx) => {
    const l = guessLang(ctx.from?.language_code);
    const c = db.client(ctx.from!.id) ?? db.upsertClient(ctx.from!.id, ctx.from!.first_name, l);
    await ctx.reply(t(c.lang).welcome(ctx.from!.first_name, salon.name), { reply_markup: menu(c.lang) });
  });

  bot.command("lang", async (ctx) => {
    db.upsertClient(ctx.from!.id, ctx.from!.first_name, "ro");
    const order = ["ro", "ru", "en"];
    const next = order[(order.indexOf(lang(ctx)) + 1) % order.length];
    db.setLang(ctx.from!.id, next);
    await ctx.reply({ ro: "Română ✓", ru: "Русский ✓", en: "English ✓" }[next]!, { reply_markup: menu(next) });
  });

  // ---- booking flow -------------------------------------------------------------------------

  const serviceKeyboard = (l: string) => {
    const kb = new InlineKeyboard();
    for (const s of services) kb.text(`${s.name[l as "ro"]} · ${s.minutes} ${t(l).min} · ${s.price} lei`, `svc:${s.id}`).row();
    return kb;
  };

  const masterKeyboard = (serviceId: string, l: string) => {
    const kb = new InlineKeyboard().text(t(l).anyMaster, "mst:any").row();
    for (const id of serviceById(serviceId)!.masters) {
      const m = masterById(id)!;
      kb.text(`${m.name}, ${m.role[l as "ro"]}`, `mst:${id}`).row();
    }
    return kb.text(t(l).back, "back:svc");
  };

  const dayKeyboard = (d: Draft, l: string) => {
    const ids = d.masterId === "any" ? serviceById(d.serviceId!)!.masters : [d.masterId!];
    const kb = new InlineKeyboard();
    let inRow = 0;
    for (let i = 0; i < salon.bookAheadDays; i++) {
      const day = addDays(today().day, i);
      if (!ids.some((id) => workingHours(masterById(id)!, day))) continue; // nobody works that day
      kb.text(fmtDay(day, l), `day:${day}`);
      if (++inRow % 3 === 0) kb.row();
    }
    const backTo = serviceById(d.serviceId!)!.masters.length > 1 ? "back:mst" : "back:svc";
    return kb.row().text(t(l).back, backTo);
  };

  const timeKeyboard = (slots: number[], l: string) => {
    const kb = new InlineKeyboard();
    slots.forEach((min, i) => {
      kb.text(fmtTime(min), `t:${min}`);
      if ((i + 1) % 4 === 0) kb.row();
    });
    return kb.row().text(t(l).back, "back:day");
  };

  const slots = (d: Draft) =>
    slotsFor({ serviceId: d.serviceId!, masterId: d.masterId!, day: d.day!, busyFor: (m, day) => db.busy(m, day), today: today() });

  async function showTimes(ctx: Context, d: Draft, l: string, prefix = "") {
    const free = [...slots(d).keys()];
    if (!free.length) {
      await ctx.editMessageText(prefix + t(l).noTimes, { reply_markup: dayKeyboard(d, l) });
      return;
    }
    await ctx.editMessageText(prefix + t(l).chooseTime(fmtDay(d.day!, l)), { reply_markup: timeKeyboard(free, l) });
  }

  bot.hears(both("menuBook"), async (ctx) => {
    db.upsertClient(ctx.from!.id, ctx.from!.first_name, lang(ctx));
    drafts.set(ctx.from!.id, {});
    const l = lang(ctx);
    await ctx.reply(t(l).chooseService, { reply_markup: serviceKeyboard(l) });
  });

  bot.callbackQuery(/^svc:(.+)$/, async (ctx) => {
    const l = lang(ctx);
    const service = serviceById(ctx.match[1]);
    if (!service) return ctx.answerCallbackQuery();
    const d: Draft = { serviceId: service.id };
    drafts.set(ctx.from.id, d);
    if (service.masters.length === 1) {
      d.masterId = service.masters[0];
      await ctx.editMessageText(t(l).chooseDay, { reply_markup: dayKeyboard(d, l) });
    } else {
      await ctx.editMessageText(t(l).chooseMaster, { reply_markup: masterKeyboard(service.id, l) });
    }
    await ctx.answerCallbackQuery();
  });

  bot.callbackQuery(/^mst:(.+)$/, async (ctx) => {
    const l = lang(ctx);
    const d = drafts.get(ctx.from.id);
    if (!d?.serviceId) return restart(ctx);
    d.masterId = ctx.match[1];
    await ctx.editMessageText(t(l).chooseDay, { reply_markup: dayKeyboard(d, l) });
    await ctx.answerCallbackQuery();
  });

  bot.callbackQuery(/^day:(\d{4}-\d\d-\d\d)$/, async (ctx) => {
    const d = drafts.get(ctx.from.id);
    if (!d?.masterId) return restart(ctx);
    d.day = ctx.match[1];
    await showTimes(ctx, d, lang(ctx));
    await ctx.answerCallbackQuery();
  });

  bot.callbackQuery(/^t:(\d+)$/, async (ctx) => {
    const l = lang(ctx);
    const d = drafts.get(ctx.from.id);
    if (!d?.day) return restart(ctx);
    d.start = Number(ctx.match[1]);
    const s = serviceById(d.serviceId!)!;
    const who = d.masterId === "any" ? t(l).anyMaster : masterById(d.masterId!)!.name;
    await ctx.editMessageText(t(l).confirm(s.name[l as "ro"], who, when(d.day, d.start, l), s.price), {
      parse_mode: "HTML",
      reply_markup: new InlineKeyboard().text(t(l).yes, "ok").row().text(t(l).back, "back:time"),
    });
    await ctx.answerCallbackQuery();
  });

  bot.callbackQuery("ok", async (ctx) => {
    const l = lang(ctx);
    const d = drafts.get(ctx.from.id);
    if (d?.start === undefined) return restart(ctx);
    await ctx.answerCallbackQuery();
    if (!db.client(ctx.from.id)?.phone) {
      await ctx.editMessageReplyMarkup();
      await ctx.reply(t(l).askPhone, {
        reply_markup: new Keyboard().requestContact(t(l).sharePhone).resized().oneTime(),
      });
      return;
    }
    await finish(ctx, d, l);
  });

  bot.on("message:contact", async (ctx) => {
    const l = lang(ctx);
    // only accept the user's own number, not a contact card they forwarded
    if (ctx.message.contact.user_id !== ctx.from.id) return;
    db.setPhone(ctx.from.id, ctx.message.contact.phone_number);
    const d = drafts.get(ctx.from.id);
    if (d?.start !== undefined) await finish(ctx, d, l);
    else await ctx.reply("✓", { reply_markup: menu(l) });
  });

  async function finish(ctx: Context, d: Draft, l: string) {
    const client = db.client(ctx.from!.id)!;
    const s = serviceById(d.serviceId!)!;
    const candidates = slots(d).get(d.start!) ?? [];
    // with "any master", give the visit to whoever has the lightest day
    const masterId = [...candidates].sort((a, b) => db.bookingsOnDay(a, d.day!) - db.bookingsOnDay(b, d.day!))[0];
    try {
      if (!masterId) throw new Taken();
      const id = db.book(client.id, masterId, s.id, d.day!, d.start!, d.start! + s.minutes);
      drafts.delete(ctx.from!.id);
      await ctx.reply(t(l).booked(when(d.day!, d.start!, l)), { reply_markup: menu(l) });
      await notifyAdmin(`🆕 #${id} ${when(d.day!, d.start!, "ro")} — ${s.name.ro}, ${masterById(masterId)!.name}\n` +
        `${client.name}${client.phone ? `, ${client.phone}` : ""}`);
    } catch (e) {
      if (!(e instanceof Taken)) throw e;
      const free = [...slots(d).keys()];
      await ctx.reply(free.length ? t(l).taken : t(l).noTimes, {
        reply_markup: free.length ? timeKeyboard(free, l) : dayKeyboard(d, l),
      });
    }
  }

  bot.callbackQuery(/^back:(svc|mst|day|time)$/, async (ctx) => {
    const l = lang(ctx);
    const d = drafts.get(ctx.from.id) ?? {};
    const step = ctx.match[1];
    if (step === "svc" || !d.serviceId) await ctx.editMessageText(t(l).chooseService, { reply_markup: serviceKeyboard(l) });
    else if (step === "mst") await ctx.editMessageText(t(l).chooseMaster, { reply_markup: masterKeyboard(d.serviceId, l) });
    else if (step === "day" || !d.day) await ctx.editMessageText(t(l).chooseDay, { reply_markup: dayKeyboard(d, l) });
    else await showTimes(ctx, d, l);
    await ctx.answerCallbackQuery();
  });

  async function restart(ctx: Context) {
    const l = lang(ctx);
    await ctx.answerCallbackQuery();
    await ctx.editMessageText(t(l).chooseService, { reply_markup: serviceKeyboard(l) });
  }

  // ---- my bookings, prices, contacts --------------------------------------------------------

  bot.hears(both("menuMine"), async (ctx) => {
    const l = lang(ctx);
    const list = db.upcomingFor(ctx.from!.id, today().day);
    if (!list.length) return ctx.reply(t(l).none);
    const kb = new InlineKeyboard();
    const lines = list.map((b) => {
      kb.text(`${t(l).cancel}: ${fmtDay(b.day, l)} ${fmtTime(b.start_min)}`, `x:${b.id}`).row();
      return `• ${when(b.day, b.start_min, l)} — ${serviceById(b.service_id)?.name[l as "ro"]}, ${masterById(b.master_id)?.name}`;
    });
    await ctx.reply(`${t(l).yours}\n${lines.join("\n")}`, { reply_markup: kb });
  });

  bot.callbackQuery(/^x:(\d+)$/, async (ctx) => {
    const l = lang(ctx);
    const b = db.booking(Number(ctx.match[1]));
    await ctx.answerCallbackQuery();
    if (!b || b.tg_id !== ctx.from.id || b.status !== "active") return;
    const minutesLeft = (zonedToDate(b.day, b.start_min, salon.timezone).getTime() - Date.now()) / 60000;
    if (minutesLeft < salon.cancelUntilMinutes) return ctx.reply(t(l).tooLate(salon.phone));
    db.setStatus(b.id, "cancelled");
    await ctx.editMessageText(t(l).cancelled);
    await notifyAdmin(`❌ #${b.id} anulată de client: ${when(b.day, b.start_min, "ro")}, ${masterById(b.master_id)?.name}, ${b.client_name}`);
  });

  bot.hears(both("menuPrices"), async (ctx) => {
    const l = lang(ctx);
    const lines = services.map((s) => `${s.name[l as "ro"]} — ${s.price} lei (${s.minutes} ${t(l).min})`);
    await ctx.reply(`${t(l).prices}\n\n${lines.join("\n")}`);
  });

  bot.hears(both("menuContacts"), async (ctx) => {
    await ctx.reply(t(lang(ctx)).contacts(salon.address, salon.phone));
  });

  async function notifyAdmin(text: string) {
    if (!adminChat) return;
    try {
      await bot.api.sendMessage(adminChat, text);
    } catch (e) {
      console.error("admin notification failed:", e instanceof GrammyError ? e.description : e);
    }
  }

  bot.catch((err) => console.error(`update ${err.ctx.update.update_id}:`, err.error));

  return { bot, notifyAdmin };
}
