import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

const site = 'https://www.aocleaningco.com';
// Pages made on request with an address of their own have to be listed.
const bookingPages = ['house-cleaning', 'move-out-cleaning', 'real-estate-cleaning', 'construction-cleaning', 'commercial-cleaning']
  .map((slug) => `${site}/book/${slug}`);

export default defineConfig({
  site,
  adapter: cloudflare({ imageService: 'compile' }),
  session: false,
  // Same address style as the original site: /about, not /about/.
  trailingSlash: 'never',
  build: { format: 'file' },
  redirects: { '/home': '/', '/services-content': '/services' },
  // Private pages must be left out of the sitemap here.
  integrations: [sitemap({ filter: (page) => !/\/(home|services-content|404|thanks|admin.*)$/.test(page), customPages: bookingPages })],
});
