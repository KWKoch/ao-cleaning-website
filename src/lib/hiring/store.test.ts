import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { Application } from './application.ts';
import * as store from './store.ts';

// D1 is SQLite, so the real SQL runs here against an in-memory database.
function database(): store.Database {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../../../migrations/0010_hiring.sql', import.meta.url), 'utf8'));
  const prepare = (sql: string) => {
    let args: any[] = [];
    const s = {
      bind: (...a: unknown[]) => ((args = a), s),
      all: async () => ({ results: db.prepare(sql).all(...args) }),
      first: async () => db.prepare(sql).get(...args) ?? null,
      run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
    };
    return s;
  };
  return {
    prepare,
    batch: async (list: any[]) => {
      db.exec('BEGIN');
      try {
        const out = [];
        for (const s of list) out.push(await s.run());
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  } as unknown as store.Database;
}

const application: Application = {
  job: 'cleaner', firstName: 'Maria', lastName: 'Lopez', phone: '5035550142', email: 'maria@example.com', town: 'Keizer',
  days: ['Monday', 'Friday'], times: ['Mornings'], experience: 'None yet', transportation: 'Bus', about: '', resume: null,
};
const now = new Date('2027-01-05T18:00:00Z');
const later = (hours: number) => new Date(now.getTime() + hours * 3600_000);

test('a new application appears in the New column with its answers', async () => {
  const db = database();
  const saved = await store.addApplication(db, application, null, now);
  assert.equal(saved.status, 'added');
  const [a] = await store.listApplications(db);
  assert.equal(a.stage, 'New');
  assert.deepEqual(a.days, ['Monday', 'Friday']);
});

test('sending the same application again within a day does not add a second one', async () => {
  const db = database();
  await store.addApplication(db, application, null, now);
  assert.equal((await store.addApplication(db, application, null, later(1))).status, 'duplicate');
  assert.equal((await store.listApplications(db)).length, 1);
  assert.equal((await store.addApplication(db, application, null, later(25))).status, 'added');
});

test('a flood of applications is stopped', async () => {
  const db = database();
  for (let i = 0; i < store.MAX_PER_HOUR; i++)
    await store.addApplication(db, { ...application, email: `p${i}@example.com` }, null, now);
  assert.equal((await store.addApplication(db, application, null, now)).status, 'busy');
  assert.equal((await store.addApplication(db, application, null, later(2))).status, 'added');
});

test('moving an applicant changes the stage and records it in the history', async () => {
  const db = database();
  const { id } = await store.addApplication(db, application, null, now) as { id: string };
  assert.ok(await store.moveTo(db, id, 'Phone call', later(1)));
  const a = await store.getApplication(db, id);
  assert.equal(a!.stage, 'Phone call');
  assert.match(a!.history[0].text, /New.*Phone call/);
});

test('a stage that is not on the board is refused', async () => {
  const db = database();
  const { id } = await store.addApplication(db, application, null, now) as { id: string };
  assert.equal(await store.moveTo(db, id, 'Maybe', now), false);
  assert.equal((await store.getApplication(db, id))!.stage, 'New');
});

test('notes are kept, newest first, and blank ones ignored', async () => {
  const db = database();
  const { id } = await store.addApplication(db, application, null, now) as { id: string };
  await store.addNote(db, id, 'Called', now);
  await store.addNote(db, id, '  ', later(1));
  await store.addNote(db, id, 'Booked interview', later(2));
  assert.deepEqual((await store.getApplication(db, id))!.history.map((h) => h.text), ['Booked interview', 'Called']);
});

test('deleting removes the person and their notes, and returns the résumé to delete', async () => {
  const db = database();
  const { id } = await store.addApplication(db, application, { key: 'resumes/x', name: 'cv.pdf', type: 'application/pdf' }, now) as { id: string };
  await store.addNote(db, id, 'Called', now);
  assert.equal(await store.deleteApplication(db, id), 'resumes/x');
  assert.equal(await store.getApplication(db, id), null);
  const left = await db.prepare('SELECT count(*) AS n FROM application_notes').first<{ n: number }>();
  assert.equal(left!.n, 0);
});
