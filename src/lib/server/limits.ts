import { sha256 } from './crypto';

/** Counts one try and says whether this visitor is still under the limit. */
export async function underLimit(
  db: D1Database, kind: string, address: string, max: number, windowMinutes: number,
): Promise<boolean> {
  const bucket = Math.floor(Date.now() / 60000 / windowMinutes);
  const row = await db
    .prepare(`INSERT INTO form_hits (key, bucket, hits, seen_at) VALUES (?, ?, 1, CURRENT_TIMESTAMP)
              ON CONFLICT (key, bucket) DO UPDATE SET hits = hits + 1 RETURNING hits`)
    .bind(`${kind}:${await sha256(address)}`, bucket)
    .first<{ hits: number }>();
  return row!.hits <= max;
}

/** Forms include this hidden field. People leave it empty; spam bots fill it in. */
export const TRAP_FIELD = 'website';
export const isTrapped = (form: FormData) => String(form.get(TRAP_FIELD) ?? '') !== '';
