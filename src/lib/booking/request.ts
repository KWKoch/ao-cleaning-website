import { estimate, type Estimate, type Job } from './pricing';
import { addDays, isDate, type Moment } from './schedule';
import { extraLabels, findService, frequencyLabels, type Field, type Service } from './services';
import type { Settings } from './settings';

export type Errors = Record<string, string>;
export interface JobRequest {
  service: Service;
  job: Job;
  estimate: Estimate;
  answers: [label: string, value: string][];
  /** Last day the visit can happen. */
  until?: string;
}
export interface BookingRequest extends JobRequest {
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

const text = (form: FormData, name: string, max = 200) => String(form.get(name) ?? '').trim().slice(0, max);
export const isEmail = (s: string) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(s) && s.length <= 200;
export const isPhone = (s: string) => s.replace(/\D/g, '').length >= 10 && s.length <= 40;

function readField(field: Field, value: string): { shown: string } | { error: string } {
  if (!value) return field.required ? { error: 'Please fill this in.' } : { shown: '' };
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

/** Reads the part of the form about the space, and prices it. */
export function parseJob(form: FormData, settings: Settings): Result<JobRequest> {
  const service = findService(text(form, 'service'));
  if (!service) return { ok: false, errors: { service: 'Pick a service.' } };
  const errors: Errors = {};
  const answers: JobRequest['answers'] = [];
  const job: Job = { service: service.slug, sqft: Number(text(form, 'sqft')) };
  let until: string | undefined;

  for (const field of service.fields) {
    const value = text(form, field.name);
    const read = readField(field, value);
    if ('error' in read) {
      errors[field.name] = read.error;
      continue;
    }
    if (read.shown) answers.push([field.label, read.shown]);
    if (field.name === 'stage') job.stage = value;
    if (field.deadline) until = field.deadline === 'on' ? value : addDays(value, -1);
  }
  if (service.repeats) {
    job.frequency = text(form, 'frequency') || 'once';
    if (!Object.hasOwn(frequencyLabels, job.frequency)) errors.frequency = 'Pick how often.';
    else answers.push(['How often', frequencyLabels[job.frequency as keyof typeof frequencyLabels]]);
  }
  if (service.slug in settings.speeds && form.get('hours')) {
    job.hours = Number(text(form, 'hours'));
    if (!(job.hours >= settings.minimumHours && job.hours <= 100) || job.hours % 0.5) errors.hours = `Enter ${settings.minimumHours} hours or more.`;
    answers.push(['Booked by the hour', `${job.hours} cleaner-hours`]);
  } else if (service.extras) {
    job.extras = [...new Set(form.getAll('extras').map(String))];
    if (job.extras.some((e) => !Object.hasOwn(extraLabels, e))) errors.extras = 'Pick from the list of extras.';
    else if (job.extras.length) answers.push(['Extras', job.extras.map((e) => extraLabels[e as keyof typeof extraLabels]).join(', ')]);
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { service, job, estimate: estimate(settings, job), answers, until } };
}

/** The price as one text, to notice when it changed after the page was opened. */
export const priceKey = (e: Estimate) => (e.kind === 'fixed' ? String(e.price) : e.kind === 'range' ? `${e.low}-${e.high}` : '');

/** Reads and checks the whole booking form. Whether the time is still free is up to createBooking. */
export function parseRequest(form: FormData, settings: Settings, now: Moment): Result<BookingRequest> {
  const parsed = parseJob(form, settings);
  const errors: Errors = parsed.ok ? {} : { ...parsed.errors };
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
  if (!isDate(date) || date < now.date || !Number.isInteger(start)) errors.date = 'Pick a day and time.';
  if (parsed.ok) {
    const { until } = parsed.value;
    if (until && date > until) errors.date = 'Pick a time before your deadline.';
    if (text(form, 'price') !== priceKey(parsed.value.estimate)) errors.price = 'Our prices changed while this page was open. Please check the new price, then send again.';
  }
  if (!parsed.ok || Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { ...parsed.value, ...contact, date, start } };
}
