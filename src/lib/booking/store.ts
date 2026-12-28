import { randomToken } from '../server/crypto';
import type { BookingRequest } from './request';
import { addDays, daysBetween, freeStarts, hoursUntil, isOpen, type Busy, type Moment } from './schedule';
import { frequencyDays, type ServiceSlug } from './services';
import { defaultSettings, type Frequency, type Settings } from './settings';

export type Status = 'requested' | 'confirmed' | 'needs_time' | 'declined' | 'cancelled';
export interface Booking {
  id: number;
  token: string;
  created_at: string;
  service: ServiceSlug;
  visit: 'clean' | 'walkthrough';
  status: Status;
  date: string;
  start_min: number;
  end_min: number;
  crew: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  town: string;
  notes: string;
  answers: string;
  price_low: number | null;
  price_high: number | null;
  frequency: Frequency;
  series_id: number | null;
  series_no: number | null;
  repeat_from: string | null;
  repeat_start: number | null;
  repeat_on: number;
  /** Set when the first visit is a deep clean and the later ones aren't. */
  later_price: number | null;
  later_minutes: number | null;
  owner_note: string;
  reminded: number;
}

export async function loadSettings(db: D1Database): Promise<Settings> {
  const row = await db.prepare("SELECT value FROM settings WHERE key = 'booking'").first<{ value: string }>();
  return row ? { ...defaultSettings, ...JSON.parse(row.value) } : defaultSettings;
}

export async function saveSettings(db: D1Database, settings: Settings): Promise<void> {
  await db
    .prepare(`INSERT INTO settings (key, value) VALUES ('booking', ?)
              ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`)
    .bind(JSON.stringify(settings))
    .run();
}

export async function loadBusy(db: D1Database, from: string): Promise<Busy[]> {
  const { results } = await db
    .prepare(`SELECT date, start_min AS start, end_min AS "end", crew FROM bookings
              WHERE status IN ('requested', 'confirmed') AND date >= ?`)
    .bind(from)
    .all<Busy>();
  return results;
}

export const getById = (db: D1Database, id: number) => db.prepare('SELECT * FROM bookings WHERE id = ?').bind(id).first<Booking>();
export const getByToken = (db: D1Database, token: string) => db.prepare('SELECT * FROM bookings WHERE token = ?').bind(token).first<Booking>();

/** A booking and its repeat visits, first to last. */
export async function visits(db: D1Database, firstId: number): Promise<Booking[]> {
  return (await db.prepare('SELECT * FROM bookings WHERE id = ?1 OR series_id = ?1 ORDER BY date, start_min').bind(firstId).all<Booking>()).results;
}

// One statement both checks the time and takes it, so two people can't get it.
const CLASH = `EXISTS (SELECT 1 FROM bookings b WHERE b.status IN ('requested', 'confirmed')
  AND b.date = ? AND b.crew = ? AND b.start_min < ? AND b.end_min > ? AND b.id <> ?)`;
const clashValues = (s: Settings, date: string, crew: number, start: number, end: number, id = 0) =>
  [date, crew, end + s.travelMinutes, start - s.travelMinutes, id];

type Row = Partial<Booking> & Pick<Booking, 'date' | 'start_min' | 'end_min' | 'status'>;

/** Adds a row with the first free crew. Returns null when every crew is busy. */
async function insertIfFree(db: D1Database, s: Settings, row: Row): Promise<Booking | null> {
  for (let crew = 1; crew <= s.crews; crew++) {
    const full = { ...row, crew, token: randomToken() };
    const names = Object.keys(full);
    const added = await db
      .prepare(`INSERT INTO bookings (${names.join(', ')}) SELECT ${names.map(() => '?').join(', ')} WHERE NOT ${CLASH} RETURNING *`)
      .bind(...Object.values(full), ...clashValues(s, row.date, crew, row.start_min, row.end_min))
      .first<Booking>();
    if (added) return added;
  }
  return null;
}

/** Saves a request. Returns null when the time isn't offered, or was just taken. */
export async function createBooking(db: D1Database, s: Settings, r: BookingRequest, now: Moment): Promise<Booking | null> {
  const { estimate: e } = r;
  const busy = await loadBusy(db, r.date);
  if (daysBetween(now.date, r.date) > s.windowDays) return null;
  if (!freeStarts({ settings: s, busy, date: r.date, minutes: e.minutes, now }).includes(r.start)) return null;

  const auto = s.autoApprove && s.towns.some((town) => town.toLowerCase() === r.town.toLowerCase());
  const booking = await insertIfFree(db, s, {
    service: r.service.slug, visit: e.visit, status: 'requested', date: r.date, start_min: r.start, end_min: r.start + e.minutes,
    name: r.name, email: r.email, phone: r.phone, address: r.address, town: r.town, notes: r.notes,
    answers: JSON.stringify(r.answers),
    // No price until the estimator sets one, because customers see this one.
    price_low: r.quoted ? e.low : null, price_high: r.quoted ? e.high : null, later_price: r.quoted ? e.later?.price ?? null : null, later_minutes: e.later?.minutes ?? null,
    // The answers keep how often the cleaning itself will be.
    frequency: (e.visit === 'clean' ? r.job.frequency ?? 'once' : 'once') as Frequency,
  });
  if (!booking || !auto) return booking;
  await confirm(db, s, booking.id, now);
  return getById(db, booking.id);
}

const changed = async (statement: D1PreparedStatement) => (await statement.run()).meta.changes > 0;

/** Approves a request. A repeating clean also gets its later visits. */
export async function confirm(db: D1Database, s: Settings, id: number, now: Moment): Promise<boolean> {
  const done = await changed(db
    .prepare(`UPDATE bookings SET status = 'confirmed', repeat_from = date, repeat_start = start_min,
              repeat_on = (frequency <> 'once' AND visit = 'clean') WHERE id = ? AND status = 'requested'`)
    .bind(id));
  if (done) await extendSeries(db, s, now, id);
  return done;
}

export const decline = (db: D1Database, id: number) =>
  changed(db.prepare("UPDATE bookings SET status = 'declined' WHERE id = ? AND status = 'requested'").bind(id));

export const cancel = (db: D1Database, id: number) =>
  changed(db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ? AND status IN ('requested', 'confirmed', 'needs_time')").bind(id));

/** Moves a visit. The owner may pick a time outside opening hours, but not one that clashes. */
export async function move(db: D1Database, s: Settings, id: number, date: string, start: number): Promise<boolean> {
  const booking = await getById(db, id);
  if (!booking || !['requested', 'confirmed', 'needs_time'].includes(booking.status)) return false;
  const end = start + booking.end_min - booking.start_min;
  for (let crew = 1; crew <= s.crews; crew++) {
    const moved = await changed(db
      .prepare(`UPDATE bookings SET date = ?, start_min = ?, end_min = ?, crew = ?, reminded = 0,
                status = CASE status WHEN 'needs_time' THEN 'confirmed' ELSE status END
                WHERE id = ? AND NOT ${CLASH}`)
      .bind(date, start, end, crew, id, ...clashValues(s, date, crew, start, end, id)));
    if (moved) return true;
  }
  return false;
}

/** What the crew should read on the visits after a deep first one. */
const laterAnswers = (answers: string) => JSON.stringify((JSON.parse(answers) as [string, string][])
  .filter(([label]) => label !== 'Extras')
  .map(([label, value]) => [label, label === 'Level of clean' ? 'Standard, after a deep first visit' : value]));

/** Adds the repeat visits that now fall inside the booking window. Returns the new ones. */
export async function extendSeries(db: D1Database, s: Settings, now: Moment, onlyId?: number): Promise<Booking[]> {
  const { results: firsts } = await db
    .prepare(`SELECT b.*, (SELECT MAX(series_no) FROM bookings v WHERE v.series_id = b.id) AS last_no
              FROM bookings b WHERE repeat_on = 1 AND (?1 IS NULL OR id = ?1)`)
    .bind(onlyId ?? null)
    .all<Booking & { last_no: number | null }>();
  const added: Booking[] = [];
  for (const { last_no, id, token, created_at, crew, ...first } of firsts) {
    const step = frequencyDays[first.frequency as keyof typeof frequencyDays];
    const start = first.repeat_start!;
    const end = start + (first.later_minutes ?? first.end_min - first.start_min);
    for (let no = (last_no ?? 0) + 1; ; no++) {
      const date = addDays(first.repeat_from!, no * step);
      if (daysBetween(now.date, date) > s.windowDays) break;
      if (date <= now.date) continue;
      const row: Row = {
        ...first, date, start_min: start, end_min: end, status: 'confirmed', series_id: id, series_no: no,
        price_low: first.later_price ?? first.price_low, price_high: first.later_price ?? first.price_high,
        answers: first.later_minutes === null ? first.answers : laterAnswers(first.answers),
        repeat_on: 0, repeat_from: null, repeat_start: null, reminded: 0, owner_note: '',
      };
      const visit = (isOpen(s, date, start, end) && (await insertIfFree(db, s, row))) || (await insertUnplaced(db, row));
      added.push(visit);
    }
  }
  return added;
}

/** A repeat visit that clashes: kept on the owner's list, without holding the time. */
async function insertUnplaced(db: D1Database, row: Row): Promise<Booking> {
  const full = { ...row, status: 'needs_time', crew: 1, token: randomToken() };
  const names = Object.keys(full);
  return (await db
    .prepare(`INSERT INTO bookings (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')}) RETURNING *`)
    .bind(...Object.values(full))
    .first<Booking>())!;
}

/** Ends a repeating clean: no new visits, and those from this date on are cancelled. */
export async function stopRepeats(db: D1Database, firstId: number, from: string): Promise<void> {
  await db.batch([
    db.prepare('UPDATE bookings SET repeat_on = 0 WHERE id = ?').bind(firstId),
    db.prepare(`UPDATE bookings SET status = 'cancelled' WHERE (id = ?1 OR series_id = ?1) AND date >= ?2
                AND status IN ('requested', 'confirmed', 'needs_time')`).bind(firstId, from),
  ]);
}

export function customerCanCancel(s: Settings, b: Booking, now: Moment): boolean {
  const hours = hoursUntil(now, b.date, b.start_min);
  return (b.status === 'requested' && hours > 0) || (b.status === 'confirmed' && hours >= s.cancelHours);
}
