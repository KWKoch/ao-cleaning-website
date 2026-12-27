import { describe, expect, test } from 'vitest';
import { estimate } from '../src/lib/booking/pricing';
import { defaultSettings as s } from '../src/lib/booking/settings';

const fixed = (service: string, sqft: number, more = {}) => {
  const e = estimate(s, { service, sqft, ...more });
  if (e.kind !== 'fixed') throw new Error(`expected a fixed price, got ${e.kind}`);
  return e;
};

describe('the growth plan’s price table', () => {
  test.each([
    ['house-cleaning', [150, 190, 250, 375]],
    ['real-estate-cleaning', [165, 250, 335, 500]],
    ['move-out-cleaning', [200, 300, 400, 600]],
  ])('%s', (service, prices) => {
    expect([1000, 1500, 2000, 3000].map((sqft) => fixed(service, sqft).price)).toEqual(prices);
  });

  test('construction and commercial show a range and book a walkthrough', () => {
    expect(estimate(s, { service: 'construction-cleaning', sqft: 2000, stage: 'final' })).toMatchObject({ kind: 'range', low: 400, high: 1200, visit: 'walkthrough', minutes: 30 });
    expect(estimate(s, { service: 'commercial-cleaning', sqft: 2000 })).toMatchObject({ kind: 'range', low: 200, high: 400, visit: 'walkthrough' });
  });
});

test('a rough construction clean has no price until the walkthrough', () => {
  expect(estimate(s, { service: 'construction-cleaning', sqft: 2000, stage: 'rough' })).toMatchObject({ kind: 'none', visit: 'walkthrough' });
});

test('a 2,000 sq ft move-out is 8 cleaner-hours in a 4-hour slot', () => {
  expect(fixed('move-out-cleaning', 2000)).toMatchObject({ cleanerHours: 8, minutes: 240, visit: 'clean' });
});

test('slot length rounds up to the half hour', () => {
  expect(fixed('house-cleaning', 1100).minutes).toBe(90); // 2.75 hours for two people is 82.5 minutes
});

test('repeat customers get their discount', () => {
  expect(['once', 'weekly', 'biweekly', 'monthly'].map((frequency) => fixed('house-cleaning', 2000, { frequency }).price)).toEqual([250, 215, 225, 240]);
});

test('discounts only apply to house cleaning', () => {
  expect(fixed('move-out-cleaning', 2000, { frequency: 'weekly' }).price).toBe(400);
});

test('extras add their flat price and time, without the discount', () => {
  const plain = fixed('house-cleaning', 2000, { frequency: 'weekly' });
  const extra = fixed('house-cleaning', 2000, { frequency: 'weekly', extras: ['oven', 'fridge'] });
  expect(extra.price - plain.price).toBe(s.extras.oven.price + s.extras.fridge.price);
  expect(extra.minutes - plain.minutes).toBe((s.extras.oven.minutes + s.extras.fridge.minutes) / s.crewSize);
});

test('by the hour uses the same rate and a three-hour minimum', () => {
  expect(fixed('house-cleaning', 2000, { hours: 6 })).toMatchObject({ price: 300, cleanerHours: 6, minutes: 180 });
  expect(fixed('house-cleaning', 2000, { hours: 1 })).toMatchObject({ price: 150, cleanerHours: 3 });
});

test('a job longer than the working day becomes a walkthrough', () => {
  expect(fixed('move-out-cleaning', 4500)).toMatchObject({ minutes: 540, visit: 'clean' });
  expect(fixed('move-out-cleaning', 4600)).toMatchObject({ visit: 'walkthrough', minutes: 30 });
});

test('changing the hourly rate changes every price', () => {
  const e = estimate({ ...s, hourlyRate: 60 }, { service: 'move-out-cleaning', sqft: 2000 });
  expect(e).toMatchObject({ price: 480 });
});
