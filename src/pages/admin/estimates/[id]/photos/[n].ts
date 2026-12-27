import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { getEstimate, photoKey } from '../../../../../lib/booking/estimates';
import { getFile } from '../../../../../lib/server/files';

export const prerender = false;

export const GET: APIRoute = async ({ params }) => {
  const estimate = await getEstimate(env.DB, Number(params.id));
  const file = estimate && (await getFile(env.FILES, photoKey(estimate.token, Number(params.n))));
  if (!file) return new Response('Photo not found', { status: 404 });
  // Only real JPEGs are stored, and the browser is told not to guess otherwise.
  return new Response(file.data, { headers: { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff' } });
};
