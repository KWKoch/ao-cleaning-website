import { expect, test } from 'vitest';
import { addDays, freeStarts, localNow, openDays } from '../src/lib/booking/schedule';
import { defaultSettings as s } from '../src/lib/booking/settings';

// 2027-01-04 is a Monday.
const now = { date: '2027-01-01', minutes: 600 };
const starts = (over = {}) => freeStarts({ settings: s, busy: [], date: '2027-01-04', minutes: 240, now, ...over });

test('an empty day offers every half hour that fits before closing', () => {
  const all = starts();
  expect([all[0], all.at(-1), all.length]).toEqual([480, 780, 11]); // 8:00 to 1:00, done by 5:00
});

test('Sunday and days off are closed', () => {
  expect(starts({ date: '2027-01-03' })).toEqual([]);
  expect(starts({ settings: { ...s, daysOff: ['2027-01-04'] } })).toEqual([]);
});

test('travel time is kept free on both sides of a job', () => {
  const busy = [{ date: '2027-01-04', start: 600, end: 720, crew: 1 }];
  expect(starts({ busy, minutes: 90 })).toEqual([480, 750, 780, 810, 840, 870, 900, 930]);
});

test('a second crew can take the same time', () => {
  const busy = [{ date: '2027-01-04', start: 480, end: 1020, crew: 1 }];
  expect(starts({ busy })).toEqual([]);
  expect(starts({ busy, settings: { ...s, crews: 2 } })).toHaveLength(11);
});

test('24 hours’ notice is needed', () => {
  expect(starts({ now: { date: '2027-01-03', minutes: 600 } })[0]).toBe(600);
  expect(starts({ now: { date: '2027-01-04', minutes: 0 } })).toEqual([]);
});

test('open days stop at the last date allowed', () => {
  const days = openDays({ settings: s, busy: [], minutes: 60, now, until: '2027-01-05' });
  expect(days.map((d) => d.date)).toEqual(['2027-01-02', '2027-01-04', '2027-01-05']);
});

test('nothing is offered past the booking window', () => {
  const days = openDays({ settings: s, busy: [], minutes: 60, now });
  expect(days.at(-1)!.date <= addDays(now.date, s.windowDays)).toBe(true);
});

test('now is read on Salem’s clock, in summer and winter', () => {
  expect(localNow(new Date('2027-01-01T07:30:00Z'))).toEqual({ date: '2026-12-31', minutes: 1410 });
  expect(localNow(new Date('2027-07-01T07:30:00Z'))).toEqual({ date: '2027-07-01', minutes: 30 });
});
