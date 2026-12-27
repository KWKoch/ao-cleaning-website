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
];
const form = (changes: Record<string, string | File | null> = {}) => {
  const f = new FormData();
  for (const [k, v] of valid) if (!(k in changes)) f.append(k, v);
  for (const [k, v] of Object.entries(changes)) if (v !== null) f.append(k, v);
  return f;
};
const errorsFor = async (changes: Record<string, string | File | null>) => {
  const r = await parseApplication(form(changes));
  return r.ok ? {} : r.errors;
};

test('a complete application is accepted and tidied', async () => {
  const r = await parseApplication(form());
  assert.ok(r.ok);
  assert.equal(r.value.firstName, 'Maria');
  assert.equal(r.value.email, 'maria@example.com');
  assert.deepEqual(r.value.days, ['Monday', 'Friday']);
  assert.equal(r.value.resume, null);
});

test('each required answer is reported when missing', async () => {
  for (const k of ['firstName', 'lastName', 'phone', 'email', 'town', 'days', 'times', 'experience', 'transportation'])
    assert.ok(k in (await errorsFor({ [k]: null })), k);
});

test('a badly formed email or short phone number is rejected', async () => {
  assert.ok((await errorsFor({ email: 'maria@' })).email);
  assert.ok((await errorsFor({ phone: '555-0142' })).phone);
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
