import { lastDay, type Errors } from '../lib/booking/request';
import { formatDate, formatLength, formatTime } from '../lib/booking/schedule';
import { findService } from '../lib/booking/services';
import { clearError, showErrors } from './form-errors';

const form = document.querySelector<HTMLFormElement>('#booking')!;
const service = findService(form.dataset.service)!;
const minutes = Number(form.dataset.minutes);
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const dateInput = form.querySelector<HTMLInputElement>('[name=date]')!;
const submit = form.querySelector<HTMLButtonElement>('[type=submit]')!;

let days = new Map<string, number[]>();
let month = '';
let loaded: string | undefined; // which deadline the calendar is showing
let search = 0;

function clearTime() {
  dateInput.value = '';
  $('times').hidden = true;
  $('times').querySelector('.pills')!.replaceChildren();
  $('chosen').hidden = true;
}

async function loadTimes() {
  const until = lastDay(new FormData(form), service) ?? '';
  if (until === loaded) return;
  loaded = until;
  const mine = ++search;
  const before = { date: dateInput.value, start: form.querySelector<HTMLInputElement>('[name=start]:checked')?.value };
  $('time-help').textContent = 'Looking for free times…';
  try {
    const res = await fetch(`/api/slots?${new URLSearchParams({ minutes: String(minutes), until })}`);
    if (!res.ok) throw new Error(String(res.status));
    const found = await res.json() as { days: { date: string; starts: number[] }[] };
    if (mine !== search) return; // the answers changed while this was loading
    days = new Map(found.days.map((d) => [d.date, d.starts]));
  } catch {
    if (mine !== search) return;
    loaded = undefined;
    $('time-help').textContent = 'The free times didn’t load. Check your connection, then reload the page.';
    return;
  }
  clearTime();
  $('calendar').hidden = days.size === 0;
  if (!days.size) {
    $('time-help').textContent = until ? 'There’s no free time before that date. Please call us and we’ll try to fit you in.' : 'There’s no free time online right now. Please call us.';
    return;
  }
  $('time-help').textContent = `It takes about ${formatLength(minutes)}. Pick a day.`;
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

form.addEventListener('input', (e) => {
  const target = e.target as HTMLInputElement;
  clearError(form, target);
  if (target.name === 'start') showChosen();
});
// A deadline limits the days to choose from.
form.addEventListener('change', () => void loadTimes());
for (const [id, step] of [['prev', -1], ['next', 1]] as const) {
  $(id).addEventListener('click', () => {
    const [y, m] = month.split('-').map(Number);
    month = new Date(Date.UTC(y, m - 1 + step)).toISOString().slice(0, 7);
    drawMonth();
  });
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  submit.disabled = true;
  let errors: Errors;
  try {
    const res = await fetch('/api/book', { method: 'POST', body: new FormData(form) });
    const answer = await res.json() as { url?: string; errors?: Errors };
    if (answer.url) {
      location.href = answer.url;
      return;
    }
    errors = answer.errors!;
    if (res.status === 409) {
      loaded = undefined;
      await loadTimes();
    }
  } catch {
    errors = { form: 'Your request didn’t go through. Please try again, or call us.' };
  }
  submit.disabled = false;
  showErrors(form, errors);
  if (errors.price) $('problem').insertAdjacentHTML('beforeend', ' <a href="">Reload the page</a>');
});

// The browser may refill the form after going back.
window.addEventListener('pageshow', () => {
  submit.disabled = false;
  void loadTimes();
});
