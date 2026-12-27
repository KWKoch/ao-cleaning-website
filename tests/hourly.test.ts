import { afterAll, beforeAll, expect, test } from 'vitest';
import { hourly } from '../src/lib/server/hourly';
import { testEnv } from './db';

let t: Awaited<ReturnType<typeof testEnv>>;
beforeAll(async () => { t = await testEnv(); });
afterAll(() => t.close());

const add = (date: string, status: string, over: Record<string, unknown> = {}) => {
  const row = {
    token: crypto.randomUUID(), service: 'house-cleaning', visit: 'clean', status, date, start_min: 480, end_min: 600, crew: 1,
    name: 'Pat Example', email: 'pat@example.com', phone: '5035550100', address: '1 Main St', town: 'Salem', answers: '[]', price_low: 250, price_high: 250, ...over,
  };
  return t.DB.prepare(`INSERT INTO bookings (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`).bind(...Object.values(row)).run();
};
const emails = async () => (await t.DB.prepare('SELECT to_address, subject, body FROM emails ORDER BY id').all<Record<string, string>>()).results;

test('reminds confirmed customers once, the day before, and reports clashes', async () => {
  const env = { DB: t.DB, EMAIL_FROM: 'x@example.com', OWNER_EMAIL: 'owner@example.com', SITE_URL: 'https://example.com' };
  await add('2027-01-05', 'confirmed');
  await add('2027-01-05', 'cancelled');
  await add('2027-01-06', 'confirmed');
  await hourly(env, new Date('2027-01-04T16:05:00Z')); // 8:05 a.m. in Salem
  expect(await emails()).toHaveLength(0);
  await hourly(env, new Date('2027-01-04T17:05:00Z'));
  await hourly(env, new Date('2027-01-04T18:05:00Z'));
  expect((await emails()).map((e) => [e.to_address, e.subject])).toEqual([['pat@example.com', 'Tomorrow at 8:00 a.m.']]);

  await t.DB.prepare('DELETE FROM emails').run();
  await add('2026-12-28', 'confirmed', { frequency: 'monthly', repeat_on: 1, repeat_from: '2026-12-28', repeat_start: 480 });
  await add('2027-01-25', 'confirmed');
  await hourly(env, new Date('2027-01-03T19:05:00Z'));
  const [clash] = await emails();
  expect(clash).toMatchObject({ to_address: 'owner@example.com', subject: 'Needs a new time: Pat Example, Monday, January 25' });
  expect(clash.body).toContain('https://example.com/admin/bookings/');
});
