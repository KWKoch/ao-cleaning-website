import { randomToken } from '../server/crypto';
import { putFile } from '../server/files';
import { estimate, type Job } from './pricing';
import type { EstimateRequest, Quote } from './request';
import { findService, type ServiceSlug } from './services';
import type { Settings } from './settings';

export interface EstimateRow {
  id: number;
  token: string;
  created_at: string;
  service: ServiceSlug;
  job: string;
  answers: string;
  name: string;
  contact: string;
  notes: string;
  photos: number;
  low: number;
  high: number;
  later: number | null;
  final: number | null;
  reply: string;
  status: 'new' | 'priced' | 'closed';
  booking_id: number | null;
}

/** Requests and their photos are deleted after this long. */
export const KEEP_DAYS = 180;
export const photoKey = (token: string, n: number) => `estimates/${token}/${n}`;

export async function createEstimate({ DB, FILES }: { DB: D1Database; FILES: KVNamespace }, r: EstimateRequest, settings: Settings): Promise<EstimateRow> {
  const rough = estimate(settings, r.job);
  const token = randomToken();
  await Promise.all(r.photos.map((photo, n) => putFile(FILES, photoKey(token, n), photo, KEEP_DAYS)));
  const row = {
    token, service: r.service.slug, job: JSON.stringify(r.job), answers: JSON.stringify(r.answers),
    name: r.name, contact: r.contact, notes: r.notes, photos: r.photos.length,
    low: rough.low, high: rough.high, later: rough.later?.price ?? null,
  };
  const names = Object.keys(row);
  return (await DB
    .prepare(`INSERT INTO estimates (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')}) RETURNING *`)
    .bind(...Object.values(row))
    .first<EstimateRow>())!;
}

export const getEstimate = (db: D1Database, id: number) => db.prepare('SELECT * FROM estimates WHERE id = ?').bind(id).first<EstimateRow>();
export const getEstimateByToken = (db: D1Database, token: string) => db.prepare('SELECT * FROM estimates WHERE token = ?').bind(token).first<EstimateRow>();

/** The job at the estimator's price, or at the rough one until there is a final price. */
export function toQuote(row: EstimateRow, settings: Settings): Quote {
  const job = JSON.parse(row.job) as Job;
  const now = estimate(settings, job);
  return {
    service: findService(row.service)!, job, answers: JSON.parse(row.answers), quoted: row.final !== null,
    estimate: {
      ...now, low: row.final ?? row.low, high: row.final ?? row.high,
      later: now.later && { ...now.later, price: row.later ?? now.later.price },
    },
  };
}

export interface FinalPrice { final: number; later: number | null; reply: string }

/** Saves the estimator's price, also on the visits that wait for one. */
export async function setPrice(db: D1Database, id: number, { final, later, reply }: FinalPrice): Promise<boolean> {
  const [saved] = await db.batch([
    db.prepare("UPDATE estimates SET final = ?, later = ?, reply = ?, status = 'priced' WHERE id = ?").bind(final, later, reply, id),
    db.prepare(`UPDATE bookings SET price_low = ?1, price_high = ?1, later_price = ?2
                WHERE (status = 'requested' OR price_low IS NULL) AND id = (SELECT booking_id FROM estimates WHERE id = ?3)`).bind(final, later, id),
    db.prepare(`UPDATE bookings SET price_low = ?1, price_high = ?1, later_price = ?2
                WHERE price_low IS NULL AND series_id = (SELECT booking_id FROM estimates WHERE id = ?3)`).bind(later ?? final, later, id),
  ]);
  return saved.meta.changes > 0;
}

export const closeEstimate = (db: D1Database, id: number) =>
  db.prepare("UPDATE estimates SET status = 'closed' WHERE id = ?").bind(id).run();

export const linkBooking = (db: D1Database, id: number, bookingId: number) =>
  db.prepare('UPDATE estimates SET booking_id = ? WHERE id = ?').bind(bookingId, id).run();
