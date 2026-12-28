import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { parseJob, parseRequest, type BookingRequest } from '../src/lib/booking/request';
import { defaultSettings as s } from '../src/lib/booking/settings';
import * as store from '../src/lib/booking/store';
import { testEnv } from './db';

let t: Awaited<ReturnType<typeof testEnv>>;
let db: D1Database;
beforeAll(async () => { t = await testEnv(); db = t.DB; });
afterAll(() => t.close());
beforeEach(async () => { await db.batch([db.prepare('DELETE FROM bookings WHERE series_id IS NOT NULL'), db.prepare('DELETE FROM bookings')]); });

const now = { date: '2027-01-01', minutes: 600 }; // a Friday
const house = {
  service: 'house-cleaning', sqft: '2000', bedrooms: '3', bathrooms: '2', pets: 'none', level: 'standard', frequency: 'once', price: '250-250',
  date: '2027-01-04', start: '480', name: 'Pat Example', email: 'pat@example.com', phone: '503 555 0100', address: '1 Main St', town: 'Salem',
};
const form = (values: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) for (const x of [v].flat()) f.append(k, x);
  return f;
};
type Values = Record<string, string | string[]>;
const parse = (over: Values = {}, base: Values = house) => {
  const f = form({ ...base, ...over });
  const job = parseJob(f, s);
  return job.ok ? parseRequest(f, { ...job.value, quoted: true }, now) : job;
};
const request = (over: Record<string, string | string[]> = {}): BookingRequest => {
  const r = parse(over);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.value;
};
const book = async (over: Record<string, string | string[]> = {}, settings = s) => (await store.createBooking(db, settings, request(over), now))!;

test('a good request is read and priced on the server', () => {
  const r = request({ extras: ['oven'], price: '275-275' });
  expect(r.estimate).toMatchObject({ low: 275 });
  expect(r.answers).toContainEqual(['Extras', 'Inside the oven']);
  expect(r.answers).toContainEqual(['Pets', 'No pets']);
});

test.each([
  ['sqft', { sqft: '20' }], ['sqft', { sqft: 'big' }], ['email', { email: 'nope' }], ['name', { name: ' ' }], ['phone', { phone: '12' }],
  ['pets', { pets: 'dragon' }], ['date', { date: '2027-02-30' }], ['frequency', { frequency: 'hourly' }], ['extras', { extras: ['roof'] }], ['level', { level: 'sparkling' }],
])('a bad %s is refused', (field, over) => {
  const r = parse(over);
  expect(r.ok ? {} : r.errors).toHaveProperty(field);
});

test('a price that changed since the page was opened is not booked silently', () => {
  const r = parse({ price: '200-200' });
  expect(r.ok ? {} : r.errors).toHaveProperty('price');
});

test('a move-out can’t be booked after its deadline, nor a listing clean on the photo day', () => {
  const move = { ...house, service: 'move-out-cleaning', contents: 'empty', keys: 'Manager', price: '400-400' };
  const listing = { ...house, service: 'real-estate-cleaning', agent: 'Lee 503', access: 'Lockbox', price: '335-335' };
  expect(parse({ deadline: '2027-01-04' }, move).ok).toBe(true);
  expect(parse({ deadline: '2027-01-03' }, move).ok).toBe(false);
  expect(parse({ photoDate: '2027-01-05' }, listing).ok).toBe(true);
  expect(parse({ photoDate: '2027-01-04' }, listing).ok).toBe(false);
});

test('two people can’t get the same time, even at the same moment', async () => {
  const both = await Promise.all([1, 2, 3].map(() => store.createBooking(db, s, request(), now)));
  expect(both.filter(Boolean)).toHaveLength(1);
});

test('a time inside another job’s travel time is refused', async () => {
  await book(); // 8:00 to 10:30
  expect(await store.createBooking(db, s, request({ start: '630' }), now)).toBeNull();
  expect(await store.createBooking(db, s, request({ start: '660' }), now)).not.toBeNull();
});

test('times that were never offered are refused', async () => {
  const never: Record<string, string>[] = [{ start: '481' }, { start: '960' }, { date: '2027-01-03' }, { date: '2028-01-03' }];
  for (const over of never) {
    expect(await store.createBooking(db, s, request(over), now)).toBeNull();
  }
});

test('two crews take two jobs at once, not three', async () => {
  const two = { ...s, crews: 2 };
  expect([await book({}, two), await book({}, two), await book({}, two)].filter(Boolean)).toHaveLength(2);
});

test('the owner approves by default; automatic approval leaves other towns to them', async () => {
  const auto = { ...s, autoApprove: true };
  expect((await book()).status).toBe('requested');
  expect((await book({ date: '2027-01-05' }, auto)).status).toBe('confirmed');
  expect((await book({ date: '2027-01-06', town: 'Dallas' }, auto)).status).toBe('requested');
});

test('declining or cancelling frees the time, and can only happen once', async () => {
  const a = await book();
  expect(await store.decline(db, a.id)).toBe(true);
  expect(await store.decline(db, a.id)).toBe(false);
  const b = await book();
  expect(await store.confirm(db, s, b.id, now)).toBe(true);
  expect(await store.cancel(db, b.id)).toBe(true);
  expect(await book()).not.toBeNull();
});

test('a job can move to a free time but not onto another job', async () => {
  const a = await book();
  const b = await book({ start: '780' });
  expect(await store.move(db, s, b.id, '2027-01-04', 540)).toBe(false);
  expect(await store.move(db, s, a.id, '2027-01-04', 510)).toBe(true); // overlaps only itself
  expect(await store.getById(db, a.id)).toMatchObject({ start_min: 510, end_min: 660 });
});

test('approving a weekly clean books the later visits, and clashes are left for the owner', async () => {
  const clash = await book({ date: '2027-01-11' });
  const weekly = await book({ frequency: 'weekly', price: '215-215' });
  expect(await store.visits(db, weekly.id)).toHaveLength(1); // nothing held before approval
  await store.confirm(db, s, weekly.id, now);
  const all = await store.visits(db, weekly.id);
  expect(all.map((v) => [v.date, v.status]).slice(0, 3)).toEqual([['2027-01-04', 'confirmed'], ['2027-01-11', 'needs_time'], ['2027-01-18', 'confirmed']]);
  expect(all.at(-1)!.date).toBe('2027-03-01'); // the last Monday in the 60 days
  expect(await store.extendSeries(db, s, now)).toEqual([]); // nothing to add twice

  const later = await store.extendSeries(db, s, { date: '2027-01-08', minutes: 600 });
  expect(later.map((v) => v.date)).toEqual(['2027-03-08']);
  expect(clash.status).toBe('requested');

  await store.stopRepeats(db, weekly.id, '2027-01-12');
  const left = (await store.visits(db, weekly.id)).filter((v) => v.status !== 'cancelled');
  expect(left.map((v) => v.date)).toEqual(['2027-01-04', '2027-01-11']);
  expect(await store.extendSeries(db, s, { date: '2027-02-08', minutes: 600 })).toEqual([]);
});

test('a series that starts with a deep clean goes on at the standard price and length', async () => {
  const deep = await book({ level: 'deep', frequency: 'weekly', extras: ['oven'], price: '400-400' });
  await store.confirm(db, s, deep.id, now);
  const [first, second] = await store.visits(db, deep.id);
  expect(first).toMatchObject({ price_low: 400, start_min: 480, end_min: 720 });
  expect(second).toMatchObject({ price_low: 215, price_high: 215, start_min: 480, end_min: 630 });
  expect(JSON.parse(second.answers)).toContainEqual(['Level of clean', 'Standard, after a deep first visit']);
  expect(second.answers).not.toContain('Extras');
});

test('customers can cancel until the notice period', async () => {
  const b = await book();
  await store.confirm(db, s, b.id, now);
  const saved = (await store.getById(db, b.id))!;
  expect(store.customerCanCancel(s, saved, { date: '2027-01-03', minutes: 480 })).toBe(true);
  expect(store.customerCanCancel(s, saved, { date: '2027-01-03', minutes: 481 })).toBe(false);
});

test('settings are saved over the defaults', async () => {
  expect(await store.loadSettings(db)).toEqual(s);
  await store.saveSettings(db, { ...s, hourlyRate: 60 });
  expect((await store.loadSettings(db)).hourlyRate).toBe(60);
  await db.prepare('DELETE FROM settings').run();
});

test('a walkthrough is one visit, however often the cleaning will be', async () => {
  const f = form({ ...house, sqft: '20000', frequency: 'weekly' });
  const job = parseJob(f, s);
  if (!job.ok) throw new Error(JSON.stringify(job.errors));
  const r = parseRequest(f, job.value, now);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  expect(await store.createBooking(db, s, r.value, now)).toMatchObject({ visit: 'walkthrough', frequency: 'once' });
  expect(r.value.answers).toContainEqual(['How often', 'Weekly']);
});

test('commercial and construction jobs are not booked online', () => {
  const jobs: Values[] = [
    { service: 'commercial-cleaning', sqft: '5000', space: 'office', restrooms: '2', afterHours: 'yes', address: '1 Main St' },
    { service: 'construction-cleaning', sqft: '5000', stage: 'final', finishDate: '2027-02-01', address: '1 Main St' },
  ];
  for (const over of jobs) {
    const r = parse(over);
    expect(r.ok ? {} : r.errors).toEqual({ form: expect.stringContaining('call') });
  }
});
