import { estimate, type Estimate, type Job } from './pricing';
import { addDays, isDate, type Moment } from './schedule';
import { extraLabels, findService, sizeField, type Field, type Service } from './services';
import type { Settings } from './settings';

export type Errors = Record<string, string>;
export type Answers = [label: string, value: string][];
/** What the customer told us about the job. */
export interface Details {
  service: Service;
  job: Job;
  answers: Answers;
}
/** A job and its price. */
export interface Quote extends Details {
  estimate: Estimate;
  /** The estimator set the price. Until then only the owner sees it. */
  quoted: boolean;
}
export interface EstimateRequest extends Details {
  name: string;
  /** An email address or a phone number. */
  contact: string;
  notes: string;
  photos: File[];
}
export interface BookingRequest extends Quote {
  date: string;
  start: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  town: string;
  notes: string;
}
type Result<T> = { ok: true; value: T } | { ok: false; errors: Errors };

export const MAX_PHOTOS = 6;
/** The page shrinks photos to well under this before sending them. */
export const MAX_PHOTO_BYTES = 4_000_000;

const text = (form: FormData, name: string, max = 200) => String(form.get(name) ?? '').trim().slice(0, max);
export const isEmail = (s: string) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(s) && s.length <= 200;
export const isPhone = (s: string) => s.replace(/\D/g, '').length >= 10 && s.length <= 40;

function readField(field: Field, value: string): { shown: string } | { error: string } {
  if (!value) return { error: field.type === 'select' ? 'Pick one.' : 'Please fill this in.' };
  if (field.type === 'number') {
    const n = Number(value);
    if (!Number.isInteger(n) || n < field.min! || n > field.max!) return { error: `Enter a whole number from ${field.min!.toLocaleString('en-US')} to ${field.max!.toLocaleString('en-US')}.` };
    return { shown: n.toLocaleString('en-US') };
  }
  if (field.type === 'select') {
    const option = field.options!.find(([v]) => v === value);
    return option ? { shown: option[1] } : { error: 'Pick one of the choices.' };
  }
  if (field.type === 'date' && !isDate(value)) return { error: 'Enter a date.' };
  return { shown: value };
}

function readFields(form: FormData, fields: Field[]) {
  const errors: Errors = {};
  const answers: Answers = [];
  for (const field of fields) {
    const read = readField(field, text(form, field.name));
    if ('error' in read) errors[field.name] = read.error;
    else answers.push([field.label, read.shown]);
  }
  return { errors, answers };
}

/** Reads the answers about the job. The page and the server both use this. */
export function readJob(form: FormData): Result<Details> {
  const service = findService(text(form, 'service'));
  if (!service) return { ok: false, errors: { service: 'Pick a service.' } };
  const { errors, answers } = readFields(form, [sizeField, ...service.quick]);
  const value = (name: string) => (service.quick.some((f) => f.name === name) ? text(form, name) : undefined);
  const job: Job = {
    service: service.slug, sqft: Number(text(form, 'sqft')),
    level: value('level'), frequency: value('frequency'), stage: value('stage'),
  };
  if (service.extras) {
    job.extras = [...new Set(form.getAll('extras').map(String))];
    if (job.extras.some((e) => !Object.hasOwn(extraLabels, e))) errors.extras = 'Pick from the list of extras.';
    else if (job.extras.length) answers.push(['Extras', job.extras.map((e) => extraLabels[e as keyof typeof extraLabels]).join(', ')]);
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { service, job, answers } };
}

/** Reads the answers about the job, with our own rough price. */
export function parseJob(form: FormData, settings: Settings): Result<Quote> {
  const read = readJob(form);
  return read.ok ? { ok: true, value: { ...read.value, estimate: estimate(settings, read.value.job), quoted: false } } : read;
}

const isJpeg = async (file: File) => {
  const start = new Uint8Array(await file.slice(0, 3).arrayBuffer());
  return start[0] === 0xff && start[1] === 0xd8 && start[2] === 0xff;
};

/** Reads and checks the whole estimate form. */
export async function parseEstimate(form: FormData): Promise<Result<EstimateRequest>> {
  const parsed = readJob(form);
  const errors: Errors = parsed.ok ? {} : { ...parsed.errors };
  const person = { name: text(form, 'name'), contact: text(form, 'contact'), notes: text(form, 'notes', 2000) };
  if (!person.name) errors.name = 'Enter your name.';
  if (!isEmail(person.contact) && !isPhone(person.contact)) errors.contact = 'Enter an email address, or a phone number with its area code.';
  const photos = form.getAll('photos').filter((p): p is File => typeof p !== 'string' && p.size > 0);
  if (photos.length > MAX_PHOTOS) errors.photos = `Please send ${MAX_PHOTOS} photos or fewer.`;
  else if (photos.some((p) => p.size > MAX_PHOTO_BYTES)) errors.photos = 'One of the photos is too large.';
  else if (!(await Promise.all(photos.map(isJpeg))).every(Boolean)) errors.photos = 'One of the photos can’t be read. Please remove it or pick another.';
  if (!parsed.ok || Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { ...parsed.value, ...person, photos } };
}

/** The price as one text, to notice when it changed after the page was opened. */
export const priceKey = (e: Pick<Estimate, 'low' | 'high'>) => `${e.low}-${e.high}`;

/** Last day the visit can happen, from the deadline the customer typed. */
export function lastDay(form: FormData, service: Service): string | undefined {
  const field = service.visit?.find((f) => f.deadline);
  const value = field && text(form, field.name);
  if (!value || !isDate(value)) return undefined;
  return field.deadline === 'on' ? value : addDays(value, -1);
}

/** Reads and checks the form for picking a time. Whether the time is still free is up to createBooking. */
export function parseRequest(form: FormData, quote: Quote, now: Moment): Result<BookingRequest> {
  if (!quote.service.visit) return { ok: false, errors: { form: 'This service isn’t booked online. Please call us.' } };
  const { errors, answers } = readFields(form, quote.service.visit);
  const contact = {
    name: text(form, 'name'), email: text(form, 'email'), phone: text(form, 'phone'),
    address: text(form, 'address'), town: text(form, 'town', 80), notes: text(form, 'notes', 2000),
  };
  if (!contact.name) errors.name = 'Enter your name.';
  if (!isEmail(contact.email)) errors.email = 'Enter an email address, like name@example.com.';
  if (!isPhone(contact.phone)) errors.phone = 'Enter a phone number with its area code.';
  if (!contact.address) errors.address = 'Enter the street address of the space.';
  if (!contact.town) errors.town = 'Enter the town.';
  const date = text(form, 'date');
  const start = Number(text(form, 'start') || NaN);
  const until = lastDay(form, quote.service);
  if (!isDate(date) || date < now.date || !Number.isInteger(start)) errors.date = 'Pick a day and time.';
  else if (until && date > until) errors.date = 'Pick a time before your deadline.';
  if (quote.quoted && text(form, 'price') !== priceKey(quote.estimate)) errors.price = 'Your price changed while this page was open. Please check the new price, then send again.';
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { ...quote, ...contact, answers: [...quote.answers, ...answers], date, start } };
}
