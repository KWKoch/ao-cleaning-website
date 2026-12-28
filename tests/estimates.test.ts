import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import * as estimates from '../src/lib/booking/estimates';
import { onConfirmed, onEstimate, onPriced, onRequested } from '../src/lib/booking/notify';
import { parseEstimate, parseRequest } from '../src/lib/booking/request';
import { defaultSettings as s } from '../src/lib/booking/settings';
import { confirm, createBooking, getById, loadSettings, visits } from '../src/lib/booking/store';
import { getFile } from '../src/lib/server/files';
import { testEnv } from './db';

let t: Awaited<ReturnType<typeof testEnv>>;
beforeAll(async () => { t = await testEnv(); });
afterAll(() => t.close());
beforeEach(async () => { await t.DB.batch(['estimates', 'bookings', 'emails'].map((name) => t.DB.prepare(`DELETE FROM ${name}`))); });

const now = { date: '2027-01-01', minutes: 600 };
const house = { service: 'house-cleaning', sqft: '2000', level: 'deep', frequency: 'once', name: 'Pat Example', contact: 'pat@example.com', notes: '' };
const jpeg = (size = 10) => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), new Uint8Array(size)], 'a.jpg', { type: 'image/jpeg' });
const form = (values: Record<string, string>, photos: File[] = []) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.append(k, v);
  for (const p of photos) f.append('photos', p);
  return f;
};
const parse = (over: Record<string, string> = {}, photos: File[] = []) => parseEstimate(form({ ...house, ...over }, photos));
const save = async (over: Record<string, string> = {}, photos: File[] = []) => {
  const r = await parse(over, photos);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return estimates.createEstimate(t, r.value, s);
};
const mail = async () => (await t.DB.prepare('SELECT to_address, subject, body, reply_to FROM emails ORDER BY id').all<Record<string, string>>()).results;
const env = () => ({ DB: t.DB, EMAIL_FROM: 'a@example.com', OWNER_EMAIL: 'owner@example.com' });

test('service, size, level, a name and one way to reach them are enough', async () => {
  const e = await save();
  expect(e).toMatchObject({ service: 'house-cleaning', low: 375, high: 375, final: null, status: 'new', photos: 0, contact: 'pat@example.com' });
  expect(JSON.parse(e.answers)).toContainEqual(['Level of clean', expect.stringContaining('Deep')]);
});

test.each([
  ['service', { service: 'gardening' }], ['sqft', { sqft: '' }], ['level', { level: '' }], ['name', { name: ' ' }], ['contact', { contact: 'pat' }], ['contact', { contact: '555 0100' }],
])('a bad %s is refused', async (field, over) => {
  const r = await parse(over);
  expect(r.ok ? {} : r.errors).toHaveProperty(field);
});

test('a phone number works in place of an email', async () => {
  expect((await parse({ contact: '(503) 555-0100' })).ok).toBe(true);
});

test('photos are kept privately and in order', async () => {
  const e = await save({}, [jpeg(1), jpeg(2)]);
  expect(e.photos).toBe(2);
  expect((await getFile(t.FILES, estimates.photoKey(e.token, 1)))!.data.byteLength).toBe(6);
});

test('too many photos, huge ones and other files are refused', async () => {
  const text = new File(['<script>'], 'a.jpg', { type: 'image/jpeg' });
  for (const photos of [Array.from({ length: 7 }, () => jpeg()), [jpeg(4_000_001)], [text]]) {
    const r = await parse({}, photos);
    expect(r.ok ? {} : r.errors).toHaveProperty('photos');
  }
});

test('the estimator’s price is what the customer books at', async () => {
  const e = await save();
  expect(await estimates.setPrice(t.DB, e.id, { final: 420, later: null, reply: 'Includes the garage.' })).toBe(true);
  const quote = estimates.toQuote((await estimates.getEstimate(t.DB, e.id))!, await loadSettings(t.DB));
  expect(quote.estimate).toMatchObject({ low: 420, high: 420, visit: 'clean', minutes: 240 });

  const visit = { bedrooms: '3', bathrooms: '2', pets: 'none', date: '2027-01-04', start: '480', price: '420-420', name: 'Pat', email: 'pat@example.com', phone: '503 555 0100', address: '1 Main St', town: 'Salem' };
  const r = parseRequest(form(visit), quote, now);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  const b = (await createBooking(t.DB, s, r.value, now))!;
  expect(b).toMatchObject({ price_low: 420, price_high: 420 });
  expect(JSON.parse(b.answers).map(([q]: string[]) => q)).toEqual(['Square feet', 'Level of clean', 'How often', 'Bedrooms', 'Bathrooms', 'Pets']);

  // A price set after the visit was requested reaches the booking too.
  await estimates.linkBooking(t.DB, e.id, b.id);
  await estimates.setPrice(t.DB, e.id, { final: 450, later: null, reply: '' });
  expect(await getById(t.DB, b.id)).toMatchObject({ price_low: 450, price_high: 450 });
});

test('the owner hears about each request, and the customer gets the final price by email', async () => {
  const e = await save({ notes: 'Two cats' }, [jpeg()]);
  await onEstimate(env(), e, 'https://site.example');
  const [customer, owner] = await mail();
  expect(customer).toMatchObject({ to_address: 'pat@example.com' });
  expect(customer.subject + customer.body).not.toContain('$');
  expect(owner.body).toContain('$375');
  expect(owner).toMatchObject({ to_address: 'owner@example.com', reply_to: 'pat@example.com' });
  expect(owner.body).toContain(`https://site.example/admin/estimates/${e.id}`);
  expect(owner.body).toContain('Two cats');

  await estimates.setPrice(t.DB, e.id, { final: 420, later: null, reply: 'Includes the garage.' });
  await onPriced(env(), (await estimates.getEstimate(t.DB, e.id))!, 'https://site.example');
  const last = (await mail()).at(-1)!;
  expect(last.body).toContain('$420');
  expect(last.body).toContain('Includes the garage.');
  expect(last.body).toContain(`https://site.example/estimate/${e.token}`);
});

test('a customer who left a phone number gets no email, and the owner’s email can’t be answered to a number', async () => {
  const e = await save({ contact: '(503) 555-0100' });
  await onEstimate(env(), e, 'https://site.example');
  await onPriced(env(), { ...e, final: 400 }, 'https://site.example');
  const sent = await mail();
  expect(sent.map((m) => m.to_address)).toEqual(['owner@example.com']);
  expect(sent[0].reply_to).toBeNull();
});

test('customers are never told the hours or rate behind a price', async () => {
  const e = await save();
  const visit = { bedrooms: '3', bathrooms: '2', pets: 'none', date: '2027-01-04', start: '480', price: '375-375', name: 'Pat', email: 'pat@example.com', phone: '503 555 0100', address: '1 Main St', town: 'Salem' };
  const r = parseRequest(form(visit), estimates.toQuote(e, s), now);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  await onEstimate(env(), e, 'https://site.example');
  await onRequested(env(), (await createBooking(t.DB, s, r.value, now))!, 'https://site.example');
  const sent = await mail();
  const [customer, owner] = ['pat@example.com', 'owner@example.com'].map((to) => sent.filter((m) => m.to_address === to));
  expect(customer).toHaveLength(2);
  for (const m of customer) expect(m.body).not.toMatch(/hour/i);
  expect(owner.at(-1)!.body).toMatch(/about 4 hours/);
});

test('no price reaches a customer, or their visits, until the estimator sets one', async () => {
  const e = await save({ frequency: 'weekly' });
  const visit = { bedrooms: '3', bathrooms: '2', pets: 'none', date: '2027-01-04', start: '480', name: 'Pat', email: 'pat@example.com', phone: '503 555 0100', address: '1 Main St', town: 'Salem' };
  const r = parseRequest(form(visit), estimates.toQuote(e, s), now);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  const b = (await createBooking(t.DB, s, r.value, now))!;
  await estimates.linkBooking(t.DB, e.id, b.id);
  await onEstimate(env(), e, 'https://site.example');
  await onRequested(env(), b, 'https://site.example');
  await confirm(t.DB, s, b.id, now);
  await onConfirmed(env(), (await getById(t.DB, b.id))!, 'https://site.example');
  const customer = (await mail()).filter((m) => m.to_address === 'pat@example.com');
  expect(customer).toHaveLength(3);
  for (const m of customer) expect(m.subject + m.body).not.toContain('$');

  // Approved before it had a price: setting one still reaches every visit.
  await estimates.setPrice(t.DB, e.id, { final: 380, later: 210, reply: '' });
  const [first, second] = await visits(t.DB, b.id);
  expect(first).toMatchObject({ price_low: 380, later_price: 210 });
  expect(second).toMatchObject({ price_low: 210, price_high: 210 });
});
