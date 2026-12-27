import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { createEstimate } from '../../lib/booking/estimates';
import { onEstimate } from '../../lib/booking/notify';
import { parseEstimate } from '../../lib/booking/request';
import { loadSettings } from '../../lib/booking/store';
import { isTrapped, underLimit } from '../../lib/server/limits';

export const prerender = false;

export const POST: APIRoute = async ({ request, url, clientAddress }) => {
  const form = await request.formData();
  if (isTrapped(form)) return Response.json({ url: '/book' });

  const parsed = await parseEstimate(form, await loadSettings(env.DB));
  if (!parsed.ok) return Response.json({ errors: parsed.errors }, { status: 422 });
  if (!(await underLimit(env.DB, 'estimate', clientAddress, 10, 60))) {
    return Response.json({ errors: { form: 'That’s a lot of requests in one hour. Please call us instead.' } }, { status: 429 });
  }
  const estimate = await createEstimate(env, parsed.value);
  await onEstimate(env, estimate, url.origin);
  return Response.json({ url: `/estimate/${estimate.token}` });
};
