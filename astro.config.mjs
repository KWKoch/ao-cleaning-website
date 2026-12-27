import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { openJobs } from './src/data/jobs.ts';

// Careers pages with unconfirmed details are noindex, so leave them out too.
const draftJobs = openJobs.filter((j) => !j.confirmed).map((j) => `/careers/${j.slug}`);
const hidden = ['/home', '/services-content', '/404', '/careers/thanks', ...(draftJobs.length ? ['/careers', ...draftJobs] : [])];

export default defineConfig({
  site: 'https://www.aocleaningco.com',
  // Same address style as the original site: /about, not /about/.
  trailingSlash: 'never',
  build: { format: 'file' },
  redirects: { '/home': '/', '/services-content': '/services' },
  // Private pages must be left out of the sitemap here.
  integrations: [sitemap({ filter: (page) => !hidden.includes(new URL(page).pathname) })],
});
