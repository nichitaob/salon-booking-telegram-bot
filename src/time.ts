// The salon thinks in local wall-clock time ("Tuesday 14:30"), reminders need real instants.
// We store day + minutes-from-midnight and convert only when we need an instant.

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export const fmtTime = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

// "2026-12-01" -> 1..7 (Monday = 1)
export const weekday = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
};

export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Local date and minutes-from-midnight right now in the given zone. */
export function nowIn(tz: string, now = new Date()): { day: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(now).map((p) => [p.type, p.value]),
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Wall-clock time in `tz` -> real instant. Handles DST by asking Intl what the offset is that day. */
export function zonedToDate(day: string, minutes: number, tz: string): Date {
  const guess = new Date(`${day}T${fmtTime(minutes)}:00Z`);
  const seen = nowIn(tz, guess);
  const drift = (Date.parse(`${seen.day}T${fmtTime(seen.minutes)}:00Z`) - guess.getTime()) / 60000;
  return new Date(guess.getTime() - drift * 60000);
}
