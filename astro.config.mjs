import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://www.aocleaningco.com',
  // Same address style as the original site: /about, not /about/.
  trailingSlash: 'never',
  build: { format: 'file' },
  redirects: { '/home': '/', '/services-content': '/services' },
  // Private pages must be left out of the sitemap here.
  integrations: [sitemap({ filter: (page) => !/\/(home|services-content|404)$/.test(page) })],
});
