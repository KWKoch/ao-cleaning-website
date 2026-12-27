import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { isSignedIn, signIn, signOut } from '../src/lib/server/auth';
import { sendEmail } from '../src/lib/server/email';
import { deleteFile, getFile, putFile } from '../src/lib/server/files';
import { underLimit } from '../src/lib/server/limits';
import { migrate } from '../src/lib/server/migrate';
import { testEnv } from './db';

let t: Awaited<ReturnType<typeof testEnv>>;
beforeAll(async () => { t = await testEnv(); });
afterAll(() => t.close());
afterEach(() => vi.unstubAllGlobals());

const mail = { to: 'a@example.com', subject: 'Hi\r\nBcc: x@example.com', text: 'Body' };
const lastEmail = () => t.DB.prepare('SELECT * FROM emails ORDER BY id DESC').first<Record<string, unknown>>();

test('migrations can run again without repeating', async () => {
  await migrate(t.DB);
  await Promise.all([migrate(t.DB), migrate(t.DB)]);
});

test('the right password signs in, and sign-out ends it', async () => {
  expect(await signIn(t.DB, 'wrong', 'right')).toBeNull();
  const token = (await signIn(t.DB, 'right', 'right'))!;
  expect(await isSignedIn(t.DB, token, 'right')).toBe(true);
  expect(await isSignedIn(t.DB, `${token}x`, 'right')).toBe(false);
  expect(await isSignedIn(t.DB, token, 'new password')).toBe(false);
  await signOut(t.DB, token, 'right');
  expect(await isSignedIn(t.DB, token, 'right')).toBe(false);
});

test('nobody can sign in while no password is set up', async () => {
  expect(await signIn(t.DB, '', undefined)).toBeNull();
  expect(await signIn(t.DB, '', '')).toBeNull();
});

test('limits count each visitor separately', async () => {
  expect(await underLimit(t.DB, 'x', '1.1.1.1', 2, 60)).toBe(true);
  expect(await underLimit(t.DB, 'x', '1.1.1.1', 2, 60)).toBe(true);
  expect(await underLimit(t.DB, 'x', '1.1.1.1', 2, 60)).toBe(false);
  expect(await underLimit(t.DB, 'x', '2.2.2.2', 2, 60)).toBe(true);
});

test('without a key an email is logged, not sent', async () => {
  const send = vi.fn();
  vi.stubGlobal('fetch', send);
  expect(await sendEmail({ DB: t.DB, EMAIL_FROM: 'x@example.com' }, mail)).toBe('off');
  expect(send).not.toHaveBeenCalled();
  expect(await lastEmail()).toMatchObject({ status: 'off', subject: 'Hi Bcc: x@example.com', body: 'Body' });
});

test('a refused email is logged as failed and does not throw', async () => {
  vi.stubGlobal('fetch', async () => new Response('bad domain', { status: 403 }));
  expect(await sendEmail({ DB: t.DB, EMAIL_FROM: 'x@example.com', RESEND_API_KEY: 'k' }, mail)).toBe('failed');
  expect(await lastEmail()).toMatchObject({ status: 'failed', error: '403 bad domain' });
});

test('files keep their name and type', async () => {
  await putFile(t.FILES, 'k', new File(['hello'], 'cv.pdf', { type: 'application/pdf' }));
  const file = (await getFile(t.FILES, 'k'))!;
  expect([file.name, file.type, new TextDecoder().decode(file.data)]).toEqual(['cv.pdf', 'application/pdf', 'hello']);
  await deleteFile(t.FILES, 'k');
  expect(await getFile(t.FILES, 'k')).toBeNull();
});
