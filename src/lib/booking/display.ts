import type { Booking } from './store';

export const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;

type Priced = Pick<Booking, 'price_low' | 'price_high'>;

export function shortPrice(b: Priced): string {
  if (b.price_low === null || b.price_high === null) return '';
  return b.price_low === b.price_high ? dollars(b.price_low) : `${dollars(b.price_low)}–${dollars(b.price_high)}`;
}
export const priceText = (b: Priced) => shortPrice(b) + (b.price_low === b.price_high ? '' : ', set after the walkthrough');

export const statusLabels = {
  requested: 'Waiting for approval', confirmed: 'Confirmed', needs_time: 'Needs a new time', declined: 'Declined', cancelled: 'Cancelled',
} as const;
