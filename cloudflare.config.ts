import { bindings, defineConfig, triggers } from 'cf/config';

// Hosting settings for Cloudflare. `npm run deploy` creates the database and
// the file store the first time it runs.
export default defineConfig({
  worker: {
    name: 'ao-cleaning-website',
    compatibilityDate: '2026-12-01',
    entrypoint: './src/worker.ts',
    env: {
      DB: bindings.d1({ name: 'ao-cleaning' }),
      FILES: bindings.kv(),
      // Where the owner's alerts go, and the address customers see emails come from.
      OWNER_EMAIL: bindings.text('cleaningcompany.ao@gmail.com'),
      EMAIL_FROM: bindings.text('AO Cleaning Company <hello@aocleaningco.com>'),
      SITE_URL: bindings.text('https://www.aocleaningco.com'),
      OWNER_PASSWORD: bindings.secret(),
      RESEND_API_KEY: bindings.secret(),
    },
    // Every hour: reminders, repeat visits and clean-up.
    triggers: [triggers.scheduled({ schedule: '5 * * * *' })],
    workersDev: true,
  },
});
