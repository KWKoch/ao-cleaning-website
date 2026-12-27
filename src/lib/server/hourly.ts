import { onClash, onReminder, type MailEnv } from '../booking/notify';
import { addDays, localNow } from '../booking/schedule';
import { KEEP_DAYS } from '../booking/estimates';
import { extendSeries, loadSettings, type Booking } from '../booking/store';

const REMIND_FROM = 9 * 60; // not before 9 a.m.

/** Runs every hour: reminders, new repeat visits, and clearing old records. */
export async function hourly(env: MailEnv & { SITE_URL: string }, clock = new Date()): Promise<void> {
  const db = env.DB;
  const now = localNow(clock);
  const settings = await loadSettings(db);

  for (const visit of await extendSeries(db, settings, now)) {
    if (visit.status === 'needs_time') await onClash(env, visit, env.SITE_URL);
  }

  if (now.minutes >= REMIND_FROM) {
    // Marked before sending: a missed reminder is better than one every hour.
    const { results } = await db
      .prepare("UPDATE bookings SET reminded = 1 WHERE status = 'confirmed' AND reminded = 0 AND date = ? RETURNING *")
      .bind(addDays(now.date, 1))
      .all<Booking>();
    for (const booking of results) await onReminder(env, booking, env.SITE_URL);
  }

  await db.batch([
    db.prepare("DELETE FROM emails WHERE created_at < datetime('now', '-90 days')"),
    db.prepare("DELETE FROM estimates WHERE created_at < datetime('now', ?)").bind(`-${KEEP_DAYS} days`),
    db.prepare('DELETE FROM owner_sessions WHERE expires_at < unixepoch()'),
    db.prepare("DELETE FROM form_hits WHERE seen_at < datetime('now', '-2 days')"),
  ]);
}
