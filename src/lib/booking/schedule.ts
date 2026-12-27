import type { Settings } from './settings';

// Dates are 'YYYY-MM-DD' and times are minutes after midnight, both on Salem's
// clock, so daylight saving can't shift a booking.
export const TIME_ZONE = 'America/Los_Angeles';
export const SLOT_STEP = 30;

export interface Moment { date: string; minutes: number }
export interface Busy { date: string; start: number; end: number; crew: number }

export function localNow(now = new Date()): Moment {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TIME_ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(now).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

const utc = (date: string) => Date.parse(`${date}T00:00:00Z`);
export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(utc(s)) && new Date(utc(s)).toISOString().startsWith(s);
export const addDays = (date: string, days: number) => new Date(utc(date) + days * 86400000).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / 86400000);
export const hoursUntil = (now: Moment, date: string, start: number) => daysBetween(now.date, date) * 24 + (start - now.minutes) / 60;

export const isOpen = (s: Settings, date: string, start: number, end: number) => {
  const hours = s.hours[new Date(utc(date)).getUTCDay()];
  return !!hours && !s.daysOff.includes(date) && start >= hours.open && end <= hours.close;
};

export function formatDate(date: string, weekday: 'long' | 'short' = 'long'): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday, month: weekday === 'long' ? 'long' : 'short', day: 'numeric' }).format(utc(date));
}
export function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`;
}
export function formatLength(minutes: number): string {
  if (minutes < 60) return `${minutes} minutes`;
  const h = minutes / 60;
  return `${Number(h.toFixed(1))} hour${h === 1 ? '' : 's'}`;
}

interface Search { settings: Settings; busy: Busy[]; minutes: number; now: Moment }

export function freeStarts({ settings: s, busy, date, minutes, now }: Search & { date: string }): number[] {
  const hours = s.hours[new Date(utc(date)).getUTCDay()];
  if (!hours) return [];
  const jobs = busy.filter((b) => b.date === date);
  const crews = Array.from({ length: s.crews }, (_, i) => i + 1);
  const starts: number[] = [];
  for (let start = hours.open; start + minutes <= hours.close; start += SLOT_STEP) {
    if (!isOpen(s, date, start, start + minutes) || hoursUntil(now, date, start) < s.noticeHours) continue;
    const free = crews.some((crew) => !jobs.some((b) =>
      b.crew === crew && b.start < start + minutes + s.travelMinutes && b.end > start - s.travelMinutes));
    if (free) starts.push(start);
  }
  return starts;
}

/** Every day that still has a free time, up to `until` or the end of the booking window. */
export function openDays(search: Search & { until?: string }): { date: string; starts: number[] }[] {
  const days = [];
  for (let i = 0; i <= search.settings.windowDays; i++) {
    const date = addDays(search.now.date, i);
    if (search.until && date > search.until) break;
    const starts = freeStarts({ ...search, date });
    if (starts.length) days.push({ date, starts });
  }
  return days;
}
