import { test } from 'vitest';
import assert from 'node:assert/strict';
import { MAX_RESUME_BYTES, parseApplication } from '../src/lib/hiring/application.ts';

const valid: [string, string][] = [
  ['job', 'cleaner'],
  ['firstName', ' Maria '],
  ['lastName', 'Lopez'],
  ['phone', '(503) 555-0142'],
  ['email', 'Maria@Example.com'],
  ['town', 'Keizer'],
  ['days', 'Monday'],
  ['days', 'Friday'],
  ['times', 'Mornings'],
  ['experience', 'None yet'],
  ['transportation', 'Bus'],
  ['availableBy', '2027-01-15'],
  ['ref1Name', 'Jo Park'], ['ref1Relation', 'Past supervisor'], ['ref1Phone', '503-555-0150'],
  ['ref2Name', 'Ana Ruiz'], ['ref2Relation', 'Cleaning customer'], ['ref2Phone', '(503) 555-0151'],
];
const today = '2027-01-05';
const form = (changes: Record<string, string | File | null> = {}) => {
  const f = new FormData();
  for (const [k, v] of valid) if (!(k in changes)) f.append(k, v);
  for (const [k, v] of Object.entries(changes)) if (v !== null) f.append(k, v);
  return f;
};
const errorsFor = async (changes: Record<string, string | File | null>) => {
  const r = await parseApplication(form(changes), today);
  return r.ok ? {} : r.errors;
};

test('a complete application is accepted and tidied', async () => {
  const r = await parseApplication(form(), today);
  assert.ok(r.ok);
  assert.equal(r.value.firstName, 'Maria');
  assert.equal(r.value.email, 'maria@example.com');
  assert.deepEqual(r.value.days, ['Monday', 'Friday']);
  assert.equal(r.value.resume, null);
  assert.equal(r.value.availableBy, '2027-01-15');
  assert.deepEqual(r.value.references, [
    { name: 'Jo Park', relation: 'Past supervisor', phone: '503-555-0150' },
    { name: 'Ana Ruiz', relation: 'Cleaning customer', phone: '(503) 555-0151' },
  ]);
});

test('each required answer is reported when missing', async () => {
  for (const k of ['firstName', 'lastName', 'phone', 'email', 'town', 'days', 'times', 'experience', 'transportation', 'availableBy',
    'ref1Name', 'ref1Relation', 'ref1Phone', 'ref2Name', 'ref2Relation', 'ref2Phone'])
    assert.ok(k in (await errorsFor({ [k]: null })), k);
});

test('a badly formed email or short phone number is rejected', async () => {
  assert.ok((await errorsFor({ email: 'maria@' })).email);
  assert.ok((await errorsFor({ phone: '555-0142' })).phone);
});

test('the available-by date can be today, but not past, impossible or over a year away', async () => {
  assert.ok(!('availableBy' in (await errorsFor({ availableBy: today }))));
  for (const d of ['2027-01-04', '2027-02-30', 'soon', '2028-06-01']) assert.ok((await errorsFor({ availableBy: d })).availableBy, d);
});

test('a reference needs a full phone number', async () => {
  assert.ok((await errorsFor({ ref2Phone: '555-0151' })).ref2Phone);
});

test('the same reference twice, or the applicant as their own reference, is rejected', async () => {
  assert.ok((await errorsFor({ ref2Phone: '+1 503 555 0150' })).ref2Phone);
  assert.ok((await errorsFor({ ref1Phone: '503.555.0142' })).ref1Phone);
});

test('a line break in the email is rejected, so it cannot add email headers', async () => {
  assert.ok((await errorsFor({ email: 'a@b.com\r\nBcc: x@y.com' })).email);
});

test('a choice that is not on the form is rejected', async () => {
  assert.ok((await errorsFor({ days: 'Someday' })).days);
  assert.ok((await errorsFor({ transportation: 'Helicopter' })).transportation);
});

test('a job that is not open is rejected', async () => {
  assert.ok((await errorsFor({ job: 'astronaut' })).job);
});

test('over-long text is rejected', async () => {
  assert.ok((await errorsFor({ about: 'x'.repeat(2001) })).about);
});

test('a PDF résumé is accepted with a safe file name', async () => {
  const r = await parseApplication(form({ resume: new File(['%PDF-1.7 hello'], '../my "cv".pdf') }));
  assert.ok(r.ok);
  assert.equal(r.value.resume?.type, 'application/pdf');
  assert.equal(r.value.resume?.name, 'my cv.pdf');
});

test('an empty file input counts as no résumé', async () => {
  const r = await parseApplication(form({ resume: new File([], '') }));
  assert.ok(r.ok && r.value.resume === null);
});

test('a file that only pretends to be a PDF is rejected', async () => {
  assert.ok((await errorsFor({ resume: new File(['<script>'], 'cv.pdf') })).resume);
});

test('a résumé over the size limit is rejected', async () => {
  const big = new File(['%PDF-', new Uint8Array(MAX_RESUME_BYTES)], 'cv.pdf');
  assert.ok((await errorsFor({ resume: big })).resume);
});

test('a filled-in hidden field marks the application as spam', async () => {
  const r = await parseApplication(form({ website: 'http://spam.example' }));
  assert.ok(!r.ok && r.spam);
});
