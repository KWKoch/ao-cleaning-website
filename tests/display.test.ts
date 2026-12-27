import { expect, test } from 'vitest';
import { priceText, shortPrice } from '../src/lib/booking/display';

test('prices read in full, also over a thousand dollars', () => {
  expect(shortPrice({ price_low: 400, price_high: 1200 })).toBe('$400–$1,200');
  expect(shortPrice({ price_low: 1240, price_high: 1240 })).toBe('$1,240');
  expect(shortPrice({ price_low: null, price_high: null })).toBe('');
  expect(priceText({ price_low: 400, price_high: 1200 })).toBe('$400–$1,200, set after the walkthrough');
});
