import { handle } from '@astrojs/cloudflare/handler';

export default {
  async fetch(request, env, ctx) {
    const response = await handle(request, env, ctx);
    // Keep the preview address out of search results (public/_headers does the
    // same for the static pages).
    if (new URL(request.url).hostname.endsWith('.workers.dev')) response.headers.set('X-Robots-Tag', 'noindex');
    return response;
  },
} satisfies ExportedHandler<Cloudflare.Env>;
