import { handle } from '@astrojs/cloudflare/handler';
import { hourly } from './lib/server/hourly';
import { databaseReady } from './lib/server/migrate';

export default {
  async fetch(request, env, ctx) {
    const response = await handle(request, env, ctx);
    // Keep the preview address out of search results (public/_headers does the
    // same for the static pages).
    if (new URL(request.url).hostname.endsWith('.workers.dev')) response.headers.set('X-Robots-Tag', 'noindex');
    return response;
  },
  async scheduled(_event, env) {
    await databaseReady(env.DB);
    await hourly(env);
  },
} satisfies ExportedHandler<Cloudflare.Env>;
