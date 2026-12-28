import { site } from '../../data/site';
import { sendEmail, type EmailEnv } from '../server/email';
import { dollars, estimatePrice, priceText } from './display';
import { formatDate, formatLength, formatTime } from './schedule';
import type { EstimateRow } from './estimates';
import { isEmail } from './request';
import { findService, frequencyLabels } from './services';
import type { Booking } from './store';

export interface MailEnv extends EmailEnv { OWNER_EMAIL: string }

const what = (b: Booking) => (b.visit === 'walkthrough' ? `${findService(b.service)!.title} walkthrough` : findService(b.service)!.title);
const when = (b: Booking) => `${formatDate(b.date)} at ${formatTime(b.start_min)}`;

/** How long a cleaning takes is only for the owner. Customers see just the price. */
function details(b: Booking, forOwner = false): string {
  const price = priceText(b);
  return [
    `Service: ${what(b)}`,
    `When: ${when(b)}${forOwner || b.visit === 'walkthrough' ? `, about ${formatLength(b.end_min - b.start_min)}` : ''}`,
    `Where: ${b.address}, ${b.town}`,
    price && `Price: ${price}`,
    b.frequency !== 'once' && `Repeats: ${frequencyLabels[b.frequency]}`,
    b.later_price !== null && `Each later visit: ${dollars(b.later_price)}`,
  ].filter(Boolean).join('\n');
}

const sign = `\n\n${site.name}\n${site.phone}`;

const toCustomer = (env: MailEnv, b: Pick<Booking, 'name' | 'email'>, subject: string, body: string) =>
  sendEmail(env, { to: b.email, replyTo: env.OWNER_EMAIL, subject, text: `Hi ${b.name.split(' ')[0]},\n\n${body}${sign}` });

const toOwner = (env: MailEnv, b: Booking, origin: string, subject: string, intro: string) =>
  sendEmail(env, {
    to: env.OWNER_EMAIL, replyTo: b.email, subject,
    text: [
      intro, details(b, true), `Customer: ${b.name}, ${b.phone}, ${b.email}`,
      (JSON.parse(b.answers) as [string, string][]).map(([q, a]) => `${q}: ${a}`).join('\n'),
      b.notes && `Notes: ${b.notes}`, `Open it: ${origin}/admin/bookings/${b.id}`,
    ].filter(Boolean).join('\n\n'),
  });

const manage = (b: Booking, origin: string) => `See or cancel it here: ${origin}/booking/${b.token}`;

export async function onRequested(env: MailEnv, b: Booking, origin: string) {
  if (b.status === 'confirmed') {
    await Promise.all([onConfirmed(env, b, origin), toOwner(env, b, origin, `Booked: ${what(b)}, ${when(b)}`, 'A new booking was approved automatically.')]);
    return;
  }
  await Promise.all([
    toCustomer(env, b, `We got your request for ${formatDate(b.date)}`, `Thanks for your request. We’re holding this time and will email you once it’s confirmed.\n\n${details(b)}\n\n${manage(b, origin)}`),
    toOwner(env, b, origin, `Please approve: ${what(b)}, ${when(b)}`, 'A new booking is waiting for your answer.'),
  ]);
}

export const onConfirmed = (env: MailEnv, b: Booking, origin: string) =>
  toCustomer(env, b, `Confirmed: ${when(b)}`, `You’re booked.\n\n${details(b)}\n\n${
    b.visit === 'clean' && b.price_low !== null ? 'The price holds if the size and condition match what you told us. If they don’t, we’ll agree a new price with you before we start.\n\n' : ''
  }${manage(b, origin)}`);

export const onDeclined = (env: MailEnv, b: Booking, origin: string) =>
  toCustomer(env, b, `We can’t make ${formatDate(b.date)}`, `Sorry, we can’t take this booking:\n\n${details(b)}\n\nTo try another time, go to ${origin}/book or call us at ${site.phone}.`);

export const onMoved = (env: MailEnv, b: Booking, origin: string) =>
  toCustomer(env, b, `New time: ${when(b)}`, `Your booking has a new time.\n\n${details(b)}\n\n${manage(b, origin)}`);

export const onCancelledByOwner = (env: MailEnv, b: Booking) =>
  toCustomer(env, b, `Cancelled: ${when(b)}`, `This booking is cancelled:\n\n${details(b)}\n\nIf you didn’t expect this, please call us at ${site.phone}.`);

export const onRepeatsStopped = (env: MailEnv, b: Booking) =>
  toCustomer(env, b, 'Your repeat cleaning has stopped', `We’ve cancelled the visits still to come for ${what(b).toLowerCase()} at ${b.address}.\n\nIf you didn’t expect this, please call us at ${site.phone}.`);

export const onCancelledByCustomer = (env: MailEnv, b: Booking, origin: string) =>
  Promise.all([
    toCustomer(env, b, `Cancelled: ${when(b)}`, `Your booking is cancelled:\n\n${details(b)}`),
    toOwner(env, b, origin, `Customer cancelled: ${what(b)}, ${when(b)}`, 'The customer cancelled this booking. The time is free again.'),
  ]);

export const onReminder = (env: MailEnv, b: Booking, origin: string) =>
  toCustomer(env, b, `Tomorrow at ${formatTime(b.start_min)}`, `This is a reminder of your booking tomorrow.\n\n${details(b)}\n\n${manage(b, origin)}\nIf you need to change something now, please call us.`);

export const onClash = (env: MailEnv, b: Booking, origin: string) =>
  toOwner(env, b, origin, `Needs a new time: ${b.name}, ${formatDate(b.date)}`, 'A repeat visit clashes with another job or a day off. Please pick a new time for it.');

/** What the customer asked about, one answer on each line. */
const asked = (e: EstimateRow) => [
  `Service: ${findService(e.service)!.title}`,
  ...(JSON.parse(e.answers) as [string, string][]).map(([q, a]) => `${q}: ${a}`),
  e.notes && `Notes: ${e.notes}`,
].filter(Boolean).join('\n');

/** A new estimate request. Customers who left a phone number hear from the estimator instead. */
export async function onEstimate(env: MailEnv, e: EstimateRow, origin: string) {
  const email = isEmail(e.contact) ? e.contact : undefined;
  const service = findService(e.service)!;
  if (email) {
    await toCustomer(env, { name: e.name, email }, 'We got your details',
      ['Thanks for asking. We’ll look at your details and send you a price.', asked(e), service.visit && `Book your time here: ${origin}/estimate/${e.token}`].filter(Boolean).join('\n\n'));
  }
  await sendEmail(env, {
    to: env.OWNER_EMAIL, replyTo: email, subject: `Estimate wanted: ${service.title}, ${e.name}`,
    text: [
      'Someone is waiting for a price.', asked(e), `Photos: ${e.photos}`, `Our rough figure, which the customer doesn’t see: ${estimatePrice(e)}`,
      `Customer: ${e.name}, ${e.contact}`, `See the photos and set the price: ${origin}/admin/estimates/${e.id}`,
    ].join('\n\n'),
  });
}

/** The estimator's price, for customers who left an email address. */
export async function onPriced(env: MailEnv, e: EstimateRow, origin: string) {
  if (!isEmail(e.contact)) return;
  await toCustomer(env, { name: e.name, email: e.contact }, `Your price: ${estimatePrice(e)}`,
    [`Your price for ${findService(e.service)!.title.toLowerCase()} is ${estimatePrice(e)}.`, e.reply, asked(e), `${e.booking_id || !findService(e.service)!.visit ? 'See it' : 'Book your time'} here: ${origin}/estimate/${e.token}`].filter(Boolean).join('\n\n'));
}
