// Stands in for "cloudflare:workers" when the site's server code runs in the
// browser. There is no email key, so the site only logs emails and sends none.
import type { Database } from 'sql.js';
import { fileStore, openDatabase } from './database';

let raw: Database;
let d1: D1Database;
export const state = { changed: false };
const changed = () => { state.changed = true; };

export function useDatabase(database: Database) {
  raw = database;
  d1 = openDatabase(raw, changed).d1;
}

export const env = {
  get DB() { return d1; },
  FILES: fileStore(() => raw, changed),
  OWNER_EMAIL: 'owner@example.com',
  EMAIL_FROM: 'AO Cleaning Company <hello@example.com>',
  SITE_URL: 'https://example.com',
  // Guards nothing: each visitor has their own made-up data.
  OWNER_PASSWORD: 'demo',
  RESEND_API_KEY: '',
};
