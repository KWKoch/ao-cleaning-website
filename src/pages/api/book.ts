import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { getEstimateByToken, linkBooking, toQuote } from '../../lib/booking/estimates';
import { onRequested } from '../../lib/booking/notify';
import { parseRequest } from '../../lib/booking/request';
import { localNow } from '../../lib/booking/schedule';
import { createBooking, loadSettings } from '../../lib/booking/store';
import { underLimit } from '../../lib/server/limits';

export const prerender = false;

/** Asks for a time for a job that already has an estimate. */
export const POST: APIRoute = async ({ request, url, clientAddress }) => {
  const form = await request.formData();
  const estimate = await getEstimateByToken(env.DB, String(form.get('estimate')));
  if (!estimate || estimate.status === 'closed') return Response.json({ errors: { form: 'This estimate has ended. Please ask for a new one.' } }, { status: 404 });
  if (estimate.booking_id) return Response.json({ url: `/estimate/${estimate.token}` });

  const settings = await loadSettings(env.DB);
  const now = localNow();
  const parsed = parseRequest(form, toQuote(estimate, settings), now);
  if (!parsed.ok) return Response.json({ errors: parsed.errors }, { status: 422 });
  if (!(await underLimit(env.DB, 'book', clientAddress, 10, 60))) {
    return Response.json({ errors: { form: 'That’s a lot of bookings in one hour. Please call us instead.' } }, { status: 429 });
  }
  const booking = await createBooking(env.DB, settings, parsed.value, now);
  if (!booking) return Response.json({ errors: { date: 'Someone just took that time. Please pick another.' } }, { status: 409 });
  await linkBooking(env.DB, estimate.id, booking.id);
  await onRequested(env, booking, url.origin);
  return Response.json({ url: `/booking/${booking.token}` });
};
