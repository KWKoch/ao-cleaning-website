import type { EstimateRow } from './estimates';
import { TIME_ZONE } from './schedule';
import type { Booking } from './store';

export const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;

type Priced = Pick<Booking, 'price_low' | 'price_high'>;

export function shortPrice(b: Priced): string {
  if (b.price_low === null || b.price_high === null) return '';
  return b.price_low === b.price_high ? dollars(b.price_low) : `${dollars(b.price_low)}–${dollars(b.price_high)}`;
}
export const priceText = (b: Priced) => shortPrice(b) + (b.price_low === b.price_high ? '' : ', set after the walkthrough');

/** The estimator's price, or the rough one: "$375, then $215 for each later visit". */
export function estimatePrice(e: Pick<EstimateRow, 'service' | 'low' | 'high' | 'final' | 'later'>): string {
  const price = shortPrice({ price_low: e.final ?? e.low, price_high: e.final ?? e.high });
  const each = e.service === 'commercial-cleaning' ? ' per visit' : '';
  return price + each + (e.later === null ? '' : `, then ${dollars(e.later)} for each later visit`);
}

/** A database time in Salem's time zone. */
export const sentAt = (at: string) =>
  new Date(`${at.replace(' ', 'T')}Z`).toLocaleString('en-US', { timeZone: TIME_ZONE, dateStyle: 'medium', timeStyle: 'short' });

export const statusLabels = {
  requested: 'Waiting for approval', confirmed: 'Confirmed', needs_time: 'Needs a new time', declined: 'Declined', cancelled: 'Cancelled',
} as const;
