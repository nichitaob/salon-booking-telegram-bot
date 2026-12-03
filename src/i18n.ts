export type Lang = "ro" | "ru" | "en";

const ro = {
  welcome: (name: string, salon: string) =>
    `Bună, ${name}! Sunt asistentul ${salon}. Aici te poți programa în câteva atingeri, fără să suni.`,
  menuBook: "Programează-te",
  menuMine: "Programările mele",
  menuPrices: "Prețuri",
  menuContacts: "Contacte",
  chooseService: "Ce serviciu dorești?",
  chooseMaster: "La cine?",
  anyMaster: "Oricine e liber",
  chooseDay: "Alege ziua:",
  chooseTime: (day: string) => `Ore libere, ${day}:`,
  noTimes: "În ziua asta nu mai sunt ore libere. Alege altă zi.",
  back: "« Înapoi",
  confirm: (s: string, m: string, when: string, price: number) =>
    `Verifică, te rog:\n\n<b>${s}</b>\n${m}\n${when}\n${price} lei\n\nConfirm?`,
  yes: "Da, confirm",
  askPhone: "Ca să te putem anunța dacă se schimbă ceva, trimite-ne numărul de telefon (butonul de mai jos).",
  sharePhone: "Trimite numărul",
  booked: (when: string) => `Gata, te așteptăm ${when}. Îți amintim cu o zi înainte și cu 2 ore înainte.`,
  taken: "Ora asta tocmai a fost ocupată. Alege alta:",
  none: "Nu ai programări viitoare.",
  yours: "Programările tale:",
  cancel: "Anulează",
  cancelled: "Programarea a fost anulată.",
  cancelledBySalon: (when: string, phone: string) =>
    `Ne pare rău, programarea din ${when} a fost anulată de salon. Te rugăm să alegi altă oră sau să ne suni: ${phone}.`,
  tooLate: (phone: string) => `Până la vizită au rămas mai puțin de 3 ore, așa că anularea se face doar telefonic: ${phone}.`,
  remind24: (when: string, s: string) => `Îți amintim: mâine, ${when}, ai programare la ${s}.`,
  remind2: (when: string, s: string) => `Peste 2 ore, la ${when}, te așteptăm la ${s}.`,
  prices: "Prețuri:",
  contacts: (addr: string, phone: string) => `${addr}\n${phone}`,
  min: "min",
  weekdays: ["Lu", "Ma", "Mi", "Jo", "Vi", "Sâ", "Du"],
  months: ["ian", "feb", "mar", "apr", "mai", "iun", "iul", "aug", "sep", "oct", "noi", "dec"],
};

const ru: typeof ro = {
  welcome: (name, salon) =>
    `Здравствуйте, ${name}! Я помощник ${salon}. Здесь можно записаться в пару касаний, без звонка.`,
  menuBook: "Записаться",
  menuMine: "Мои записи",
  menuPrices: "Цены",
  menuContacts: "Контакты",
  chooseService: "Какая услуга?",
  chooseMaster: "К какому мастеру?",
  anyMaster: "К любому свободному",
  chooseDay: "Выберите день:",
  chooseTime: (day) => `Свободное время, ${day}:`,
  noTimes: "На этот день свободного времени нет. Выберите другой.",
  back: "« Назад",
  confirm: (s, m, when, price) => `Проверьте, пожалуйста:\n\n<b>${s}</b>\n${m}\n${when}\n${price} лей\n\nПодтверждаете?`,
  yes: "Да, подтверждаю",
  askPhone: "Чтобы мы могли предупредить вас об изменениях, отправьте номер телефона (кнопка ниже).",
  sharePhone: "Отправить номер",
  booked: (when) => `Готово, ждём вас ${when}. Напомним за день и за 2 часа.`,
  taken: "Это время только что заняли. Выберите другое:",
  none: "У вас нет предстоящих записей.",
  yours: "Ваши записи:",
  cancel: "Отменить",
  cancelled: "Запись отменена.",
  cancelledBySalon: (when, phone) =>
    `К сожалению, салон отменил запись на ${when}. Пожалуйста, выберите другое время или позвоните: ${phone}.`,
  tooLate: (phone) => `До визита меньше 3 часов, отменить можно только по телефону: ${phone}.`,
  remind24: (when, s) => `Напоминаем: завтра, ${when}, вы записаны на «${s}».`,
  remind2: (when, s) => `Через 2 часа, в ${when}, ждём вас на «${s}».`,
  prices: "Цены:",
  contacts: (addr, phone) => `${addr}\n${phone}`,
  min: "мин",
  weekdays: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
  months: ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"],
};

const en: typeof ro = {
  welcome: (name, salon) => `Hi ${name}! I'm the ${salon} assistant. You can book a visit here in a few taps, no call needed.`,
  menuBook: "Book a visit",
  menuMine: "My bookings",
  menuPrices: "Prices",
  menuContacts: "Contacts",
  chooseService: "Which service?",
  chooseMaster: "With whom?",
  anyMaster: "Whoever is free",
  chooseDay: "Pick a day:",
  chooseTime: (day) => `Free times, ${day}:`,
  noTimes: "No free times left that day. Please pick another day.",
  back: "« Back",
  confirm: (s, m, when, price) => `Please check:\n\n<b>${s}</b>\n${m}\n${when}\n${price} lei\n\nConfirm?`,
  yes: "Yes, confirm",
  askPhone: "So we can let you know if anything changes, please share your phone number (button below).",
  sharePhone: "Share my number",
  booked: (when) => `Done, see you ${when}. We'll remind you the day before and 2 hours before.`,
  taken: "That time was just taken. Please pick another:",
  none: "You have no upcoming bookings.",
  yours: "Your bookings:",
  cancel: "Cancel",
  cancelled: "Your booking is cancelled.",
  cancelledBySalon: (when, phone) => `Sorry, the salon had to cancel your booking on ${when}. Please pick another time or call us: ${phone}.`,
  tooLate: (phone) => `It's less than 3 hours to your visit, so please cancel by phone: ${phone}.`,
  remind24: (when, s) => `Reminder: tomorrow, ${when}, you're booked for ${s}.`,
  remind2: (when, s) => `In 2 hours, at ${when}, we're expecting you for ${s}.`,
  prices: "Prices:",
  contacts: (addr, phone) => `${addr}\n${phone}`,
  min: "min",
  weekdays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

export const t = (lang: string) => (lang === "ru" ? ru : lang === "en" ? en : ro);

// Telegram's language_code: Russian speakers get Russian, Romanian speakers Romanian, everyone else English
export const guessLang = (code = ""): Lang => (["ru", "uk", "be", "kk"].includes(code) ? "ru" : ["ro", "mo"].includes(code) ? "ro" : "en");

export function fmtDay(day: string, lang: string) {
  const d = new Date(`${day}T12:00:00Z`);
  const s = t(lang);
  const wd = s.weekdays[(d.getUTCDay() + 6) % 7];
  return `${wd}, ${d.getUTCDate()} ${s.months[d.getUTCMonth()]}`;
}
