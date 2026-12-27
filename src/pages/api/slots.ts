import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { isDate, localNow, openDays } from '../../lib/booking/schedule';
import { loadBusy, loadSettings } from '../../lib/booking/store';

export const prerender = false;

/** Free days and start times for a visit of this length. */
export const GET: APIRoute = async ({ url }) => {
  const minutes = Number(url.searchParams.get('minutes'));
  const until = url.searchParams.get('until') ?? '';
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440 || (until && !isDate(until))) {
    return Response.json({ error: 'Bad request' }, { status: 400 });
  }
  const now = localNow();
  const settings = await loadSettings(env.DB);
  const days = openDays({ settings, busy: await loadBusy(env.DB, now.date), minutes, now, until: until || undefined });
  return Response.json({ today: now.date, days }, { headers: { 'Cache-Control': 'no-store' } });
};
