import { describe, expect, test } from 'vitest';
import { estimate } from '../src/lib/booking/pricing';
import { services } from '../src/lib/booking/services';
import { defaultSettings as s } from '../src/lib/booking/settings';

const fixed = (service: string, sqft: number, more = {}) => {
  const { low, high, ...e } = estimate(s, { service, sqft, ...more });
  expect(high).toBe(low);
  return { ...e, price: low };
};

describe('the growth plan’s price table', () => {
  test.each([
    ['house-cleaning', [150, 190, 250, 375]],
    ['real-estate-cleaning', [165, 250, 335, 500]],
    ['move-out-cleaning', [200, 300, 400, 600]],
  ])('%s', (service, prices) => {
    expect([1000, 1500, 2000, 3000].map((sqft) => fixed(service, sqft).price)).toEqual(prices);
  });

});

test('construction shows a range and books a walkthrough; a rough clean costs less than a final one', () => {
  expect(estimate(s, { service: 'construction-cleaning', sqft: 2000, stage: 'final' })).toMatchObject({ low: 400, high: 1200, visit: 'walkthrough', minutes: 30 });
  expect(estimate(s, { service: 'construction-cleaning', sqft: 2000, stage: 'rough' })).toMatchObject({ low: 200, high: 800, visit: 'walkthrough' });
});

// Portland's RKA Cleaning publishes $650 to $1,000 a month for 5,000 sq ft once
// a week, about $1,950 to $2,400 for three nights, and a $150 minimum visit.
test('commercial prices are per visit, never under the smallest visit, with a monthly total', () => {
  expect(estimate(s, { service: 'commercial-cleaning', sqft: 5000, frequency: 'weekly' })).toMatchObject({ low: 150, high: 250, monthly: { low: 650, high: 1085 }, visit: 'walkthrough' });
  expect(estimate(s, { service: 'commercial-cleaning', sqft: 5000, frequency: 'biweekly' })).toMatchObject({ monthly: { low: 325, high: 540 } });
  for (const frequency of ['once', 'monthly']) expect(estimate(s, { service: 'commercial-cleaning', sqft: 5000, frequency }).monthly).toBeUndefined();
  expect(estimate(s, { service: 'commercial-cleaning', sqft: 1000, frequency: 'weekly' })).toMatchObject({ low: 150, high: 150, atMinimum: true });
});

test('a deep clean takes one and a half times as long as a standard one', () => {
  expect(fixed('house-cleaning', 2000, { level: 'deep' })).toMatchObject({ price: 375, cleanerHours: 7.5 });
  expect(fixed('house-cleaning', 2000, { level: 'standard' }).price).toBe(250);
  expect(fixed('move-out-cleaning', 2000, { level: 'deep' }).price).toBe(400);
});

test('a repeat customer who starts with a deep clean pays the standard price after that', () => {
  expect(fixed('house-cleaning', 2000, { level: 'deep', frequency: 'weekly', extras: ['oven'] })).toMatchObject({ price: 400, discount: 0, later: { price: 215, minutes: 150, discount: 15 } });
  expect(fixed('house-cleaning', 2000, { frequency: 'weekly' }).later).toBeUndefined();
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

test('a job longer than the working day becomes a walkthrough', () => {
  expect(fixed('move-out-cleaning', 4500)).toMatchObject({ minutes: 540, visit: 'clean' });
  expect(fixed('move-out-cleaning', 4600)).toMatchObject({ visit: 'walkthrough', minutes: 30 });
});

test('changing the hourly rate changes every price', () => {
  const e = estimate({ ...s, hourlyRate: 60 }, { service: 'move-out-cleaning', sqft: 2000 });
  expect(e).toMatchObject({ low: 480, high: 480 });
});

test('how often is always the same four choices', () => {
  const asked = services.flatMap((x) => x.quick.filter((f) => f.label === 'How often').map((f) => [x.slug, f.options!.map(([value]) => value)]));
  const four = ['once', 'weekly', 'biweekly', 'monthly'];
  expect(asked).toEqual([['house-cleaning', four], ['commercial-cleaning', four]]);
});
