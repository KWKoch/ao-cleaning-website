import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { getApplication } from '../../../../lib/hiring/store';
import { getFile } from '../../../../lib/server/files';

export const prerender = false;

export const GET: APIRoute = async ({ params }) => {
  const key = (await getApplication(env.DB, params.id!))?.resumeKey;
  const file = key ? await getFile(env.FILES, key) : null;
  if (!file) return new Response('Résumé not found', { status: 404 });
  return new Response(file.data, {
    headers: {
      'Content-Type': file.type,
      // Always a download, so a stranger's file never opens inside the site.
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
};
