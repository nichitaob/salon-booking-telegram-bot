import { masterById, salon, serviceById, type Master } from "./salon.ts";
import { toMinutes, weekday } from "./time.ts";

export interface Interval {
  start: number; // minutes from midnight
  end: number;
}

/** Start times where `duration` fits between open and close without touching anything busy. */
export function freeStarts(open: number, close: number, duration: number, busy: Interval[], step: number, notBefore = 0): number[] {
  const sorted = [...busy].sort((a, b) => a.start - b.start);
  const out: number[] = [];
  // first slot on the step grid at or after both opening time and the notice limit
  let t = open + Math.max(0, Math.ceil((notBefore - open) / step)) * step;
  for (; t + duration <= close; t += step) {
    const end = t + duration;
    if (!sorted.some((b) => b.start < end && t < b.end)) out.push(t);
  }
  return out;
}

export function workingHours(master: Master, day: string): Interval | null {
  const h = master.hours[weekday(day)];
  return h ? { start: toMinutes(h[0]), end: toMinutes(h[1]) } : null;
}

export interface SlotQuery {
  serviceId: string;
  masterId: string | "any";
  day: string;
  busyFor: (masterId: string, day: string) => Interval[];
  today: { day: string; minutes: number };
}

/** Free start times for a day. With "any", a time is free if at least one suitable master is free. */
export function slotsFor(q: SlotQuery): Map<number, string[]> {
  const service = serviceById(q.serviceId);
  if (!service) return new Map();
  const ids = q.masterId === "any" ? service.masters : service.masters.filter((m) => m === q.masterId);
  const notBefore = q.day === q.today.day ? q.today.minutes + salon.minNoticeMinutes : 0;
  if (q.day < q.today.day) return new Map();

  const result = new Map<number, string[]>();
  for (const id of ids) {
    const master = masterById(id);
    const hours = master && workingHours(master, q.day);
    if (!hours) continue;
    for (const t of freeStarts(hours.start, hours.end, service.minutes, q.busyFor(id, q.day), salon.slotStep, notBefore)) {
      result.set(t, [...(result.get(t) ?? []), id]);
    }
  }
  return new Map([...result].sort((a, b) => a[0] - b[0]));
}
