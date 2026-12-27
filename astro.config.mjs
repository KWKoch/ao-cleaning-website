import cloudflare from '@astrojs/cloudflare';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://www.aocleaningco.com',
  adapter: cloudflare({ imageService: 'compile' }),
  session: false,
  redirects: { '/home': '/' },
});
