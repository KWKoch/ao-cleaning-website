import { estimate, type Estimate } from '../lib/booking/pricing';
import { dollars } from '../lib/booking/display';
import { parseJob, priceKey, type Errors, type JobRequest } from '../lib/booking/request';
import { formatDate, formatLength, formatTime } from '../lib/booking/schedule';
import type { Settings } from '../lib/booking/settings';

const form = document.querySelector<HTMLFormElement>('#booking')!;
const settings = JSON.parse(form.dataset.settings!) as Settings;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | RadioNodeList | null;
const dateInput = field('date') as HTMLInputElement;
const submit = form.querySelector<HTMLButtonElement>('[type=submit]')!;

let job: JobRequest | null = null;
let days = new Map<string, number[]>();
let month = '';
let loaded = ''; // which length and deadline the calendar is showing
let search = 0;

const plural = (n: number, word: string) => `${Number(n.toFixed(1))} ${word}${n === 1 ? '' : 's'}`;

function priceNote(e: Estimate): string {
  const each = `${dollars(settings.hourlyRate)} per cleaner per hour`;
  if (e.kind === 'none') return 'Rough cleans vary a lot, so we’ll price yours at the walkthrough.';
  if (e.kind === 'range') return `${form.dataset.service === 'commercial-cleaning' ? 'Per visit. ' : ''}We’ll set the exact price at a walkthrough of about ${formatLength(e.minutes)}.`;
  const parts = [e.atMinimum ? `Our smallest visit. About ${plural(e.cleanerHours, 'cleaner-hour')} of work.` : `${plural(e.cleanerHours, 'cleaner-hour')} at ${each}.`];
  if (e.discount) parts.push(`Includes ${e.discount}% off for repeat visits.`);
  parts.push(e.visit === 'walkthrough'
    ? 'That’s more than a day’s work, so we’ll do a short walkthrough first and plan the days with you.'
    : `${settings.crewSize === 1 ? 'One cleaner takes' : `${settings.crewSize} cleaners take`} about ${formatLength(e.minutes)}.`);
  return parts.join(' ');
}

function showPrice() {
  const byHour = (form.querySelector<HTMLInputElement>('[name=mode]:checked')?.value ?? 'size') === 'hours';
  const hours = field('hours') as HTMLInputElement | null;
  if (hours) {
    $('hours').hidden = !byHour;
    hours.disabled = !byHour;
  }
  const extras = $<HTMLFieldSetElement>('extras');
  if (extras) extras.hidden = extras.disabled = byHour;

  const sqft = field('sqft') as HTMLInputElement;
  const data = new FormData(form);
  const parsed = parseJob(data, settings);
  job = parsed.ok ? parsed.value : null;

  // The price needs only the size, so show it before the other answers are in.
  let e: Estimate | null = job?.estimate ?? null;
  if (!e && sqft.value && sqft.validity.valid && (!hours || hours.disabled || hours.validity.valid)) {
    e = estimate(settings, {
      service: form.dataset.service!, sqft: Number(sqft.value), frequency: String(data.get('frequency') ?? 'once'),
      extras: data.getAll('extras').map(String), hours: byHour ? Number(hours!.value) : undefined, stage: String(data.get('stage') ?? ''),
    });
  }
  if (byHour && sqft.value && sqft.validity.valid) {
    const bySize = estimate(settings, { service: form.dataset.service!, sqft: Number(sqft.value) });
    if (bySize.kind === 'fixed') $('suggest').textContent = `For your size we suggest ${Math.max(settings.minimumHours, Math.ceil(bySize.cleanerHours * 2) / 2)}.`;
  }
  if (e) {
    $('price').textContent = e.kind === 'fixed' ? dollars(e.price) : e.kind === 'range' ? `${dollars(e.low)}–${dollars(e.high)}` : 'Priced on site';
    $('price-note').textContent = priceNote(e);
    $('bar').hidden = false;
    $('bar-price').textContent = $('price').textContent;
  }
}

function clearTime() {
  dateInput.value = '';
  $('times').hidden = true;
  $('times').querySelector('.pills')!.replaceChildren();
  $('chosen').hidden = true;
}

async function loadTimes() {
  if (!job) {
    loaded = '';
    search++;
    clearTime();
    $('calendar').hidden = true;
    $('time-help').textContent = 'Fill in your space first and we’ll show the free times.';
    return;
  }
  const query = new URLSearchParams({ minutes: String(job.estimate.minutes), until: job.until ?? '' }).toString();
  if (query === loaded) return;
  loaded = query;
  const mine = ++search;
  const before = { date: dateInput.value, start: form.querySelector<HTMLInputElement>('[name=start]:checked')?.value };
  $('time-help').textContent = 'Looking for free times…';
  try {
    const res = await fetch(`/api/slots?${query}`);
    if (!res.ok) throw new Error(String(res.status));
    const found = await res.json() as { days: { date: string; starts: number[] }[] };
    if (mine !== search) return; // the answers changed while this was loading
    days = new Map(found.days.map((d) => [d.date, d.starts]));
  } catch {
    if (mine !== search) return;
    loaded = '';
    $('time-help').textContent = 'The free times didn’t load. Check your connection, then change any answer to try again.';
    return;
  }
  clearTime();
  $('calendar').hidden = days.size === 0;
  if (!days.size) {
    $('time-help').textContent = job.until ? 'There’s no free time before that date. Please call us and we’ll try to fit you in.' : 'There’s no free time online right now. Please call us.';
    return;
  }
  $('time-help').textContent = `${job.estimate.visit === 'walkthrough' ? 'A walkthrough' : 'Your clean'} takes about ${formatLength(job.estimate.minutes)}. Pick a day.`;
  const keep = days.has(before.date) ? before.date : '';
  month = (keep || [...days.keys()][0]).slice(0, 7);
  drawMonth();
  if (keep) pickDay(keep, before.start);
}

function drawMonth() {
  const [y, m] = month.split('-').map(Number);
  const months = [...new Set([...days.keys()].map((d) => d.slice(0, 7)))];
  $('month').textContent = new Date(Date.UTC(y, m - 1)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
  $<HTMLButtonElement>('prev').disabled = months[0] >= month;
  $<HTMLButtonElement>('next').disabled = months.at(-1)! <= month;
  const cells: HTMLElement[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => Object.assign(document.createElement('span'), { className: 'head', textContent: d }));
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  for (let d = 1; d <= last; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: String(d), disabled: !days.has(date) });
    button.setAttribute('aria-label', formatDate(date));
    button.setAttribute('aria-pressed', String(date === dateInput.value));
    button.addEventListener('click', () => pickDay(date));
    if (d === 1) button.style.gridColumnStart = String(new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 1);
    cells.push(button);
  }
  $('days').replaceChildren(...cells);
}

function pickDay(date: string, start?: string) {
  dateInput.value = date;
  $('chosen').hidden = true;
  $('days').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('aria-label') === formatDate(date))));
  $('times-label').textContent = `Start time on ${formatDate(date)}`;
  $('times').querySelector('.pills')!.replaceChildren(...days.get(date)!.map((minutes) => {
    const label = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'start', value: String(minutes), checked: String(minutes) === start });
    label.appendChild(input);
    label.appendChild(Object.assign(document.createElement('span'), { textContent: formatTime(minutes) }));
    return label;
  }));
  $('times').hidden = false;
  showChosen();
}

function showChosen() {
  const start = form.querySelector<HTMLInputElement>('[name=start]:checked');
  $('chosen').hidden = !start;
  if (start) $('chosen').textContent = `${formatDate(dateInput.value)} at ${formatTime(Number(start.value))}`;
}

function showErrors(errors: Errors) {
  form.querySelectorAll('.field-error').forEach((e) => e.remove());
  form.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid'));
  let first: HTMLElement | undefined;
  const loose: string[] = [];
  for (const [name, message] of Object.entries(errors)) {
    const input = field(name);
    if (input instanceof HTMLElement && input.type !== 'hidden' && input.type !== 'checkbox') {
      input.setAttribute('aria-invalid', 'true');
      input.insertAdjacentElement('afterend', Object.assign(document.createElement('span'), { className: 'field-error', textContent: message }));
      if (!first || input.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING) first = input;
    } else loose.push(message);
  }
  const problem = $('problem');
  problem.hidden = !Object.keys(errors).length;
  problem.textContent = loose.join(' ') || 'Some answers are missing or need a fix.';
  first?.focus();
}

function localErrors(): Errors {
  const errors: Errors = {};
  const parsed = parseJob(new FormData(form), settings);
  if (!parsed.ok) Object.assign(errors, parsed.errors);
  form.querySelectorAll<HTMLInputElement>('input[required], textarea[required], select[required]').forEach((el) => {
    if (!errors[el.name] && !el.validity.valid) errors[el.name] = el.validity.valueMissing ? 'Please fill this in.' : el.validationMessage;
  });
  if (parsed.ok && !form.querySelector('[name=start]:checked')) errors.date = 'Pick a day and time.';
  return errors;
}

form.addEventListener('input', (e) => {
  const target = e.target as HTMLInputElement;
  target.removeAttribute('aria-invalid');
  if (target.nextElementSibling?.classList.contains('field-error')) target.nextElementSibling.remove();
  if (target.name === 'start') return showChosen();
  if (target.closest('section')?.getAttribute('aria-labelledby') === 'space') showPrice();
});
// Look for times once an answer is finished, not on every key press.
form.addEventListener('change', (e) => {
  if ((e.target as HTMLElement).closest('section')?.getAttribute('aria-labelledby') === 'space') void loadTimes();
});
for (const [id, step] of [['prev', -1], ['next', 1]] as const) {
  $(id).addEventListener('click', () => {
    const [y, m] = month.split('-').map(Number);
    month = new Date(Date.UTC(y, m - 1 + step)).toISOString().slice(0, 7);
    drawMonth();
  });
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const errors = localErrors();
  showErrors(errors);
  if (Object.keys(errors).length || !job) return;
  const data = new FormData(form);
  data.set('price', priceKey(job.estimate));
  submit.disabled = true;
  try {
    const res = await fetch('/api/book', { method: 'POST', body: data });
    const answer = await res.json() as { url?: string; errors?: Errors };
    if (answer.url) {
      location.href = answer.url;
      return;
    }
    showErrors(answer.errors!);
    if (answer.errors!.price) $('problem').insertAdjacentHTML('beforeend', ' <a href="">Reload the page</a>');
    if (res.status === 409) {
      loaded = '';
      await loadTimes();
    }
  } catch {
    showErrors({ form: 'Your request didn’t go through. Please try again, or call us.' });
  }
  submit.disabled = false;
});

// The browser may refill the form after going back.
showPrice();
void loadTimes();
