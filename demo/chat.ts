import type { Transformer } from "grammy";
import type { InlineKeyboardMarkup, Message, Opts, ReplyKeyboardMarkup, Update } from "grammy/types";

import { createBot } from "../src/bot.ts";
import type { Db } from "../src/db.ts";
import { salon } from "../src/salon.ts";

const visitor = { id: 100, is_bot: false, first_name: "Alex", language_code: "en" };
const botInfo = {
  id: 200,
  is_bot: true as const,
  first_name: salon.name,
  username: "studio_mira_demo_bot",
  can_join_groups: false,
  can_read_all_group_messages: false,
  supports_inline_queries: false,
  can_connect_to_business: false,
  has_main_web_app: false,
  has_topics_enabled: false,
  allows_users_to_create_topics: false,
  can_manage_bots: false,
  supports_join_request_queries: false,
};
const chat = { id: visitor.id, type: "private" as const, first_name: visitor.first_name };
const phone = "+373 69 000 000";

type Action = (run: () => Promise<void>) => void;
type MessageInput = { text: string; entities?: Message["entities"] } | { contact: Message.ContactMessage["contact"] };

export function createChat(db: Db, history: HTMLElement, keyboard: HTMLElement, run: Action) {
  const { bot } = createBot("200:local-demo", db);
  bot.botInfo = botInfo;
  const messages = new Map<number, { message: Message; bubble: HTMLElement }>();
  let updateId = 0;
  let messageId = 0;
  let activeInline: HTMLElement | undefined;
  let selectedDay: string | undefined;
  let availability: { data: string; id: number } | undefined;
  let menu: ReplyKeyboardMarkup | undefined;

  function button(text: string, action: () => Promise<void>) {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = text;
    el.addEventListener("click", () => run(action));
    return el;
  }

  function clearInline() {
    activeInline?.remove();
    activeInline = undefined;
  }

  function appendMessage(text: string, outgoing = false) {
    const bubble = document.createElement("div");
    bubble.className = outgoing ? "bubble outgoing" : "bubble";
    bubble.textContent = text;
    history.append(bubble);
    scrollToLatest();
    return bubble;
  }

  function scrollToLatest() {
    history.scrollTop = history.scrollHeight;
  }

  const messageBase = () => ({ message_id: ++messageId, date: Math.floor(Date.now() / 1000), chat });
  const update = async (event: Omit<Update, "update_id">) => bot.handleUpdate({ update_id: ++updateId, ...event });

  async function message(input: MessageInput) {
    availability = undefined;
    clearInline();
    await update({ message: { ...messageBase(), from: visitor, ...input } });
  }

  async function callback(data: string, id: number) {
    const target = messages.get(id);
    if (!target) throw new Error("Missing chat message.");
    if (data.startsWith("day:")) selectedDay = data;
    availability = undefined;
    await update({
      callback_query: { id: String(updateId + 1), from: visitor, chat_instance: "demo", data, message: target.message },
    });
    if ((data.startsWith("day:") || data === "back:time") && selectedDay) {
      availability = { data: selectedDay, id };
    }
  }

  function inlineKeyboard(id: number, markup?: InlineKeyboardMarkup) {
    clearInline();
    if (!markup?.inline_keyboard.length) return;
    const container = document.createElement("div");
    container.className = "inline-keys";
    for (const keys of markup.inline_keyboard) {
      const row = document.createElement("div");
      for (const key of keys) {
        if ("callback_data" in key) {
          const data = key.callback_data;
          row.append(button(key.text, () => callback(data, id)));
          if (selectedDay && data.startsWith("t:")) availability = { data: selectedDay, id };
        }
      }
      if (row.childElementCount) container.append(row);
    }
    messages.get(id)!.bubble.after(container);
    activeInline = container;
    scrollToLatest();
  }

  function replyKeyboard(markup: ReplyKeyboardMarkup) {
    if (!markup.keyboard.some((row) => row.some((key) => typeof key !== "string" && "request_contact" in key))) {
      menu = markup;
    }
    keyboard.replaceChildren();
    for (const keys of markup.keyboard) {
      const row = document.createElement("div");
      for (const key of keys) {
        const label = typeof key === "string" ? key : key.text;
        const contact = typeof key !== "string" && "request_contact" in key;
        row.append(button(label, async () => {
          appendMessage(contact ? phone : label, true);
          if (contact) {
            if (menu) replyKeyboard(menu);
            await message({ contact: { phone_number: phone, first_name: visitor.first_name, user_id: visitor.id } });
          } else {
            await message({ text: label });
          }
        }));
      }
      keyboard.append(row);
    }
  }

  function renderText(bubble: HTMLElement, text: string, html?: string) {
    if (html !== "HTML") {
      bubble.textContent = text;
      return;
    }
    bubble.replaceChildren(...text.split(/<\/?b>/).map((part, index) => {
      if (index % 2 === 0) return document.createTextNode(part);
      const bold = document.createElement("strong");
      bold.textContent = part;
      return bold;
    }));
  }

  // Telegram API calls terminate here. Updates go through the same handlers as the bot on Telegram.
  const transport = (async (_next, method, payload) => {
    switch (method) {
      case "sendMessage": {
        const { text, reply_markup, parse_mode } = payload as Opts<"sendMessage">;
        const sent = { ...messageBase(), from: botInfo, text };
        const bubble = appendMessage(text);
        renderText(bubble, text, parse_mode);
        messages.set(sent.message_id, { message: sent, bubble });
        clearInline();
        if (reply_markup && "inline_keyboard" in reply_markup) inlineKeyboard(sent.message_id, reply_markup);
        if (reply_markup && "keyboard" in reply_markup) replyKeyboard(reply_markup);
        return { ok: true, result: sent };
      }
      case "editMessageText": {
        const { message_id, text, reply_markup, parse_mode } = payload as Opts<"editMessageText">;
        const target = messages.get(message_id!)!;
        if (text === undefined) throw new Error("Missing edited chat text.");
        renderText(target.bubble, text, parse_mode);
        target.message = { ...target.message, text };
        inlineKeyboard(message_id!, reply_markup);
        scrollToLatest();
        return { ok: true, result: target.message };
      }
      case "editMessageReplyMarkup": {
        const { message_id, reply_markup } = payload as Opts<"editMessageReplyMarkup">;
        inlineKeyboard(message_id!, reply_markup);
        return { ok: true, result: messages.get(message_id!)!.message };
      }
      case "answerCallbackQuery":
        return { ok: true, result: true };
      default:
        throw new Error(`Unsupported demo API method: ${method}`);
    }
  }) as Transformer;
  bot.api.config.use(transport);

  const start = () => message({ text: "/start", entities: [{ type: "bot_command", offset: 0, length: 6 }] });

  return {
    visitorId: visitor.id,
    start,
    async setLanguage(lang: string) {
      db.setLang(visitor.id, lang);
      await start();
    },
    async refreshAvailability() {
      if (availability) await callback(availability.data, availability.id);
    },
    salonCancelled(text: string) {
      appendMessage(text);
    },
  };
}
