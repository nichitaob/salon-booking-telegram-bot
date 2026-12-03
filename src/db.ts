import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

import type { Interval } from "./slots.ts";

export type Status = "active" | "cancelled" | "done" | "no_show";

export interface Booking {
  id: number;
  client_id: number;
  master_id: string;
  service_id: string;
  day: string;
  start_min: number;
  end_min: number;
  status: Status;
  client_name: string;
  client_phone: string | null;
  tg_id: number;
  lang: string;
}

export interface Client {
  id: number;
  tg_id: number;
  name: string;
  phone: string | null;
  lang: string;
}

const SCHEMA = `
create table if not exists clients (
  id         integer primary key,
  tg_id      integer not null unique,
  name       text not null,
  phone      text,
  lang       text not null default 'ro',
  created_at text not null default (datetime('now'))
);
create table if not exists bookings (
  id          integer primary key,
  client_id   integer not null references clients(id),
  master_id   text not null,
  service_id  text not null,
  day         text not null,
  start_min   integer not null,
  end_min     integer not null,
  status      text not null default 'active',
  reminded    text not null default '',   -- "24h", "24h,2h"
  created_at  text not null default (datetime('now'))
);
create index if not exists bookings_by_day on bookings (day, master_id) where status = 'active';
create table if not exists blocks (
  id         integer primary key,
  master_id  text not null,
  day        text not null,
  start_min  integer not null,
  end_min    integer not null,
  note       text
);
`;

export class Taken extends Error {}

export class Db {
  private db: DatabaseSync;

  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec("pragma journal_mode = wal; pragma foreign_keys = on;");
    this.db.exec(SCHEMA);
  }

  upsertClient(tgId: number, name: string, lang: string): Client {
    this.db.prepare(
      `insert into clients (tg_id, name, lang) values (?, ?, ?)
       on conflict (tg_id) do update set name = excluded.name`,
    ).run(tgId, name, lang);
    return this.client(tgId)!;
  }

  client(tgId: number): Client | undefined {
    return this.db.prepare("select id, tg_id, name, phone, lang from clients where tg_id = ?").get(tgId) as Client | undefined;
  }

  setPhone(tgId: number, phone: string) {
    this.db.prepare("update clients set phone = ? where tg_id = ?").run(phone, tgId);
  }

  setLang(tgId: number, lang: string) {
    this.db.prepare("update clients set lang = ? where tg_id = ?").run(lang, tgId);
  }

  busy(masterId: string, day: string): Interval[] {
    return this.db.prepare(
      `select start_min as start, end_min as end from bookings where master_id = ? and day = ? and status = 'active'
       union all
       select start_min, end_min from blocks where master_id = ? and day = ?`,
    ).all(masterId, day, masterId, day) as unknown as Interval[];
  }

  bookingsOnDay(masterId: string, day: string): number {
    const row = this.db.prepare(
      "select count(*) as n from bookings where master_id = ? and day = ? and status = 'active'",
    ).get(masterId, day) as { n: number };
    return row.n;
  }

  /**
   * Two people can press the same slot within a second of each other, so the check and the insert
   * happen inside one write transaction. The loser gets Taken and is offered other times.
   */
  book(clientId: number, masterId: string, serviceId: string, day: string, start: number, end: number): number {
    this.db.exec("begin immediate");
    try {
      const clash = this.db.prepare(
        `select 1 from bookings where master_id = ? and day = ? and status = 'active' and start_min < ? and ? < end_min
         union all
         select 1 from blocks where master_id = ? and day = ? and start_min < ? and ? < end_min`,
      ).get(masterId, day, end, start, masterId, day, end, start);
      if (clash) throw new Taken();
      const res = this.db.prepare(
        "insert into bookings (client_id, master_id, service_id, day, start_min, end_min) values (?, ?, ?, ?, ?, ?)",
      ).run(clientId, masterId, serviceId, day, start, end);
      this.db.exec("commit");
      return Number(res.lastInsertRowid);
    } catch (e) {
      this.db.exec("rollback");
      throw e;
    }
  }

  private readonly bookingSelect = `
    select b.id, b.client_id, b.master_id, b.service_id, b.day, b.start_min, b.end_min, b.status,
           c.name as client_name, c.phone as client_phone, c.tg_id, c.lang
    from bookings b join clients c on c.id = b.client_id`;

  booking(id: number): Booking | undefined {
    return this.db.prepare(`${this.bookingSelect} where b.id = ?`).get(id) as Booking | undefined;
  }

  upcomingFor(tgId: number, fromDay: string): Booking[] {
    return this.db.prepare(
      `${this.bookingSelect} where c.tg_id = ? and b.status = 'active' and b.day >= ? order by b.day, b.start_min`,
    ).all(tgId, fromDay) as unknown as Booking[];
  }

  day(day: string): Booking[] {
    return this.db.prepare(
      `${this.bookingSelect} where b.day = ? and b.status != 'cancelled' order by b.start_min`,
    ).all(day) as unknown as Booking[];
  }

  setStatus(id: number, status: Status) {
    this.db.prepare("update bookings set status = ? where id = ?").run(status, id);
  }

  blocksOn(day: string) {
    return this.db.prepare("select id, master_id, start_min, end_min, note from blocks where day = ? order by start_min")
      .all(day) as unknown as { id: number; master_id: string; start_min: number; end_min: number; note: string | null }[];
  }

  addBlock(masterId: string, day: string, start: number, end: number, note: string) {
    this.db.prepare("insert into blocks (master_id, day, start_min, end_min, note) values (?, ?, ?, ?, ?)")
      .run(masterId, day, start, end, note || null);
  }

  removeBlock(id: number) {
    this.db.prepare("delete from blocks where id = ?").run(id);
  }

  /** Active bookings in the next two days that still miss the given reminder. */
  dueForReminder(tag: string, fromDay: string, toDay: string): Booking[] {
    return this.db.prepare(
      `${this.bookingSelect} where b.status = 'active' and b.day between ? and ? and instr(b.reminded, ?) = 0`,
    ).all(fromDay, toDay, tag) as unknown as Booking[];
  }

  markReminded(id: number, tag: string) {
    this.db.prepare("update bookings set reminded = trim(reminded || ',' || ?, ',') where id = ?").run(tag, id);
  }

  stats(fromDay: string, toDay: string) {
    return this.db.prepare(
      `select count(*) filter (where status != 'cancelled') as booked,
              count(*) filter (where status = 'cancelled') as cancelled,
              count(*) filter (where status = 'no_show') as no_show
       from bookings where day between ? and ?`,
    ).get(fromDay, toDay) as { booked: number; cancelled: number; no_show: number };
  }
}
