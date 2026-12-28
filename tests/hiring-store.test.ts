import { afterEach, beforeEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { REPLY_SUBJECT } from '../src/lib/hiring/emails.ts';
import type { Application } from '../src/lib/hiring/application.ts';
import * as store from '../src/lib/hiring/store.ts';
import { testEnv } from './db';

let t: Awaited<ReturnType<typeof testEnv>>;
beforeEach(async () => { t = await testEnv(); });
afterEach(() => t.close());

const application: Application = {
  job: 'cleaner', firstName: 'Maria', lastName: 'Lopez', phone: '5035550142', email: 'maria@example.com', town: 'Keizer',
  days: ['Monday', 'Friday'], times: ['Mornings'], experience: 'None yet', transportation: 'Bus', about: '', resume: null,
  availableBy: '2027-01-15',
  references: [{ name: 'Jo Park', relation: 'Past supervisor', phone: '5035550150' }, { name: 'Ana Ruiz', relation: 'Customer', phone: '5035550151' }],
};
const now = new Date('2027-01-05T18:00:00Z');
const later = (hours: number) => new Date(now.getTime() + hours * 3600_000);

test('a new application appears in the New column with its answers', async () => {
  const db = t.DB;
  const saved = await store.addApplication(db, application, null, now);
  assert.equal(saved.status, 'added');
  const [a] = await store.listApplications(db);
  assert.equal(a.stage, 'New');
  assert.deepEqual(a.days, ['Monday', 'Friday']);
  assert.equal(a.availableBy, '2027-01-15');
  assert.deepEqual(a.references, application.references);
});

test('sending the same application again within a day does not add a second one', async () => {
  const db = t.DB;
  await store.addApplication(db, application, null, now);
  assert.equal((await store.addApplication(db, application, null, later(1))).status, 'duplicate');
  assert.equal((await store.listApplications(db)).length, 1);
  assert.equal((await store.addApplication(db, application, null, later(25))).status, 'added');
});

test('moving an applicant changes the stage and records it in the history', async () => {
  const db = t.DB;
  const { id } = await store.addApplication(db, application, null, now) as { id: string };
  assert.ok(await store.moveTo(db, id, 'Phone call', later(1)));
  const a = await store.getApplication(db, id);
  assert.equal(a!.stage, 'Phone call');
  assert.match(a!.history[0].text, /New.*Phone call/);
});

test('a stage that is not on the board is refused', async () => {
  const db = t.DB;
  const { id } = await store.addApplication(db, application, null, now) as { id: string };
  assert.equal(await store.moveTo(db, id, 'Maybe', now), false);
  assert.equal((await store.getApplication(db, id))!.stage, 'New');
});

test('notes are kept, newest first, and blank ones ignored', async () => {
  const db = t.DB;
  const { id } = await store.addApplication(db, application, null, now) as { id: string };
  await store.addNote(db, id, 'Called', now);
  await store.addNote(db, id, '  ', later(1));
  await store.addNote(db, id, 'Booked interview', later(2));
  assert.deepEqual((await store.getApplication(db, id))!.history.map((h) => h.text), ['Booked interview', 'Called']);
});

test('deleting removes the person, their notes and logged emails, and returns the résumé to delete', async () => {
  const db = t.DB;
  const { id } = await store.addApplication(db, application, { key: 'resumes/x', name: 'cv.pdf' }, now) as { id: string };
  await store.addNote(db, id, 'Called', now);
  const log = (to: string, subject: string, body: string) =>
    db.prepare("INSERT INTO emails (to_address, subject, body, status) VALUES (?, ?, ?, 'sent')").bind(to, subject, body).run();
  await log('owner@example.com', 'New application', `https://x/admin/hiring/${id}`);
  await log('maria@example.com', REPLY_SUBJECT, 'Hi Maria');
  await log('maria@example.com', 'Your booking', 'Not about the job');
  assert.equal(await store.deleteApplication(db, id), 'resumes/x');
  assert.equal(await store.getApplication(db, id), null);
  const left = await db.prepare('SELECT count(*) AS n FROM application_notes').first<{ n: number }>();
  assert.equal(left!.n, 0);
  const mails = await db.prepare('SELECT subject FROM emails').all<{ subject: string }>();
  assert.deepEqual(mails.results.map((m) => m.subject), ['Your booking']);
});

test('an application saved before references were asked for still opens', async () => {
  await t.DB.prepare(`INSERT INTO applications (id, created_at, job, first_name, last_name, phone, email, town, days, times, experience, transportation, about)
    VALUES ('old', '2026-12-27', 'cleaner', 'A', 'B', '1', 'a@b.co', 'Salem', '[]', '[]', 'None yet', 'Bus', '')`).run();
  const a = (await store.getApplication(t.DB, 'old'))!;
  assert.deepEqual([a.availableBy, a.references], ['', []]);
});
