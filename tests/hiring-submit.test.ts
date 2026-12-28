import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'vitest';
import { listApplications } from '../src/lib/hiring/store.ts';
import { submitApplication } from '../src/lib/hiring/submit.ts';
import { getFile } from '../src/lib/server/files';
import { addDays, localNow } from '../src/lib/booking/schedule';
import { testEnv } from './db';

let t: Awaited<ReturnType<typeof testEnv>>;
beforeEach(async () => { t = await testEnv(); });
afterEach(() => t.close());
const env = () => ({ ...t, EMAIL_FROM: 'x@example.com', OWNER_EMAIL: 'owner@example.com', SITE_URL: 'https://example.com' });

function form(extra: Record<string, string | File> = {}) {
  const f = new FormData();
  const answers = {
    job: 'cleaner', firstName: 'Maria', lastName: 'Lopez', phone: '5035550142', email: 'maria@example.com', town: 'Keizer',
    days: 'Monday', times: 'Mornings', experience: 'None yet', transportation: 'Bus',
    availableBy: addDays(localNow().date, 10), ref1Name: 'Jo Park', ref1Relation: 'Past supervisor', ref1Phone: '5035550150',
    ref2Name: 'Ana Ruiz', ref2Relation: 'Customer', ref2Phone: '5035550151', ...extra,
  };
  for (const [k, v] of Object.entries(answers)) f.append(k, v);
  return f;
}
const emails = async () =>
  (await t.DB.prepare('SELECT to_address, reply_to FROM emails ORDER BY to_address').all<{ to_address: string; reply_to: string }>()).results;

test('an application reaches the board, stores the résumé, and emails both people', async () => {
  const r = await submitApplication(env(), form({ resume: new File(['%PDF-1.7 hi'], 'cv.pdf') }), '1.1.1.1');
  assert.equal(r.status, 200);
  const [a] = await listApplications(t.DB);
  assert.equal(a.lastName, 'Lopez');
  assert.equal((await getFile(t.FILES, a.resumeKey!))!.name, 'cv.pdf');
  assert.deepEqual((await emails()).map((e) => e.to_address), ['maria@example.com', 'owner@example.com']);
  assert.equal((await emails())[1].reply_to, 'maria@example.com');
});

test('a mistake comes back with its message and saves nothing', async () => {
  const r = await submitApplication(env(), form({ email: 'nope' }), '1.1.1.1');
  assert.equal(r.status, 400);
  assert.ok(r.errors!.email);
  assert.equal((await listApplications(t.DB)).length, 0);
});

test('a bot is told it worked, but nothing is saved or sent', async () => {
  const r = await submitApplication(env(), form({ website: 'spam' }), '1.1.1.1');
  assert.equal(r.status, 200);
  assert.equal((await listApplications(t.DB)).length, 0);
  assert.equal((await emails()).length, 0);
});

test('sending twice saves one application and emails once', async () => {
  await submitApplication(env(), form(), '1.1.1.1');
  assert.equal((await submitApplication(env(), form(), '1.1.1.1')).status, 200);
  assert.equal((await listApplications(t.DB)).length, 1);
  assert.equal((await emails()).length, 2);
});

test('one visitor sending many applications is stopped', async () => {
  const send = (i: number, ip: string) => submitApplication(env(), form({ email: `p${i}@example.com` }), ip);
  for (let i = 0; i < 5; i++) assert.equal((await send(i, '1.1.1.1')).status, 200);
  assert.equal((await send(6, '1.1.1.1')).status, 429);
  assert.equal((await send(7, '2.2.2.2')).status, 200);
});
