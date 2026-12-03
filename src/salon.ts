// Everything the salon owner would change lives here: services, staff, hours, booking rules.

export interface Service {
  id: string;
  name: { ro: string; ru: string; en: string };
  minutes: number;
  price: number; // MDL
  masters: string[];
}

export interface Master {
  id: string;
  name: string;
  role: { ro: string; ru: string; en: string };
  // weekday (1 = Monday ... 7 = Sunday) -> [from, to] in "HH:MM"
  hours: Partial<Record<number, [string, string]>>;
}

export const salon = {
  name: "Studio Mira",
  address: "str. Alexandru cel Bun 51, Chișinău",
  phone: "+373 22 000 000",
  timezone: "Europe/Chisinau",
  slotStep: 15, // minutes between possible start times
  bookAheadDays: 14,
  minNoticeMinutes: 60, // no bookings for "in 10 minutes"
  cancelUntilMinutes: 180, // clients can cancel themselves up to 3 h before
};

export const masters: Master[] = [
  {
    id: "ana",
    name: "Ana",
    role: { ro: "stilist", ru: "стилист", en: "stylist" },
    hours: { 1: ["10:00", "19:00"], 2: ["10:00", "19:00"], 3: ["10:00", "19:00"], 4: ["12:00", "20:00"], 5: ["10:00", "19:00"], 6: ["10:00", "16:00"] },
  },
  {
    id: "irina",
    name: "Irina",
    role: { ro: "manichiură, pedichiură", ru: "маникюр, педикюр", en: "manicure, pedicure" },
    hours: { 2: ["09:00", "18:00"], 3: ["09:00", "18:00"], 4: ["09:00", "18:00"], 5: ["09:00", "18:00"], 6: ["09:00", "18:00"] },
  },
  {
    id: "victoria",
    name: "Victoria",
    role: { ro: "stilist, colorist", ru: "стилист-колорист", en: "stylist, colourist" },
    hours: { 1: ["11:00", "20:00"], 3: ["11:00", "20:00"], 5: ["11:00", "20:00"], 6: ["10:00", "17:00"], 7: ["10:00", "15:00"] },
  },
];

export const services: Service[] = [
  { id: "cut-w", name: { ro: "Tuns damă", ru: "Женская стрижка", en: "Women's haircut" }, minutes: 60, price: 350, masters: ["ana", "victoria"] },
  { id: "cut-m", name: { ro: "Tuns bărbați", ru: "Мужская стрижка", en: "Men's haircut" }, minutes: 30, price: 200, masters: ["ana", "victoria"] },
  { id: "color", name: { ro: "Vopsit (o nuanță)", ru: "Окрашивание в один тон", en: "Single-colour dye" }, minutes: 120, price: 900, masters: ["victoria"] },
  { id: "blow", name: { ro: "Coafat / styling", ru: "Укладка", en: "Blow-dry / styling" }, minutes: 45, price: 250, masters: ["ana", "victoria"] },
  { id: "mani", name: { ro: "Manichiură cu gel", ru: "Маникюр с покрытием", en: "Gel manicure" }, minutes: 90, price: 400, masters: ["irina"] },
  { id: "pedi", name: { ro: "Pedichiură", ru: "Педикюр", en: "Pedicure" }, minutes: 75, price: 450, masters: ["irina"] },
];

export const serviceById = (id: string) => services.find((s) => s.id === id);
export const masterById = (id: string) => masters.find((m) => m.id === id);
