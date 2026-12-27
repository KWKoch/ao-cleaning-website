import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { onRequested } from '../../lib/booking/notify';
import { parseRequest } from '../../lib/booking/request';
import { localNow } from '../../lib/booking/schedule';
import { createBooking, loadSettings } from '../../lib/booking/store';
import { isTrapped, underLimit } from '../../lib/server/limits';

export const prerender = false;

export const POST: APIRoute = async ({ request, url, clientAddress }) => {
  const form = await request.formData();
  if (isTrapped(form)) return Response.json({ url: '/book' });

  const settings = await loadSettings(env.DB);
  const now = localNow();
  const parsed = parseRequest(form, settings, now);
  if (!parsed.ok) return Response.json({ errors: parsed.errors }, { status: 422 });
  if (!(await underLimit(env.DB, 'book', clientAddress, 10, 60))) {
    return Response.json({ errors: { form: 'That’s a lot of bookings in one hour. Please call us instead.' } }, { status: 429 });
  }
  const booking = await createBooking(env.DB, settings, parsed.value, now);
  if (!booking) return Response.json({ errors: { date: 'Someone just took that time. Please pick another.' } }, { status: 409 });
  await onRequested(env, booking, url.origin);
  return Response.json({ url: `/booking/${booking.token}` });
};
