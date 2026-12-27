import { isDate } from './schedule';
import { extraLabels } from './services';
import type { Settings } from './settings';

export interface SettingField {
  name: string;
  label: string;
  unit?: string;
  min: number;
  max: number;
  step: number;
  get: (s: Settings) => number;
}

/** Each name is the path to the value inside Settings. */
const at = (name: string) => (s: Settings) => name.split('.').reduce<unknown>((o, key) => (o as Record<string, unknown>)[key], s) as number;
const f = (name: string, label: string, min: number, max: number, step: number, unit?: string): SettingField => ({ name, label, unit, min, max, step, get: at(name) });

export const settingsFields: { title: string; hint?: string; fields: SettingField[] }[] = [
  {
    title: 'Prices',
    fields: [
      f('hourlyRate', 'Rate for one cleaner for one hour', 1, 500, 0.01, '$'),
      f('minimum', 'Smallest price for a visit', 0, 5000, 1, '$'),
    ],
  },
  {
    title: 'Square feet one cleaner cleans in an hour',
    hint: 'This turns the size of a space into hours. A smaller number means more hours and a higher price.',
    fields: [
      f('speeds.house-cleaning', 'House cleaning, standard', 20, 5000, 1, 'sq ft'),
      f('speeds.move-out-cleaning', 'Move-out cleaning', 20, 5000, 1, 'sq ft'),
      f('speeds.real-estate-cleaning', 'Real estate listing', 20, 5000, 1, 'sq ft'),
      f('deepTimes', 'A deep house clean, compared with a standard one', 1, 5, 0.05, 'times as long'),
    ],
  },
  {
    title: 'Price ranges per square foot, for one visit',
    hint: 'Shown before a walkthrough. No visit costs less than your smallest price.',
    fields: [
      f('ranges.construction-cleaning.low', 'Final construction clean, from', 0.01, 20, 0.01, '$'),
      f('ranges.construction-cleaning.high', 'Final construction clean, to', 0.01, 20, 0.01, '$'),
      f('ranges.construction-rough.low', 'Rough construction clean, from', 0.01, 20, 0.01, '$'),
      f('ranges.construction-rough.high', 'Rough construction clean, to', 0.01, 20, 0.01, '$'),
      f('ranges.commercial-cleaning.low', 'Commercial, from', 0.01, 20, 0.01, '$'),
      f('ranges.commercial-cleaning.high', 'Commercial, to', 0.01, 20, 0.01, '$'),
    ],
  },
  {
    title: 'Discounts for repeat house cleaning',
    fields: [
      f('discounts.weekly', 'Every week', 0, 100, 1, '%'),
      f('discounts.biweekly', 'Every 2 weeks', 0, 100, 1, '%'),
      f('discounts.monthly', 'Every 4 weeks', 0, 100, 1, '%'),
    ],
  },
  {
    title: 'Extras',
    fields: Object.entries(extraLabels).flatMap(([key, label]) => [
      f(`extras.${key}.price`, `${label}, price`, 0, 1000, 1, '$'),
      f(`extras.${key}.minutes`, `${label}, time for one cleaner`, 0, 600, 5, 'minutes'),
    ]),
  },
  {
    title: 'Crews and calendar',
    fields: [
      f('crewSize', 'Cleaners in a crew', 1, 20, 1),
      f('crews', 'Jobs you can run at the same time', 1, 20, 1),
      f('travelMinutes', 'Travel time between jobs', 0, 240, 5, 'minutes'),
      f('walkthroughMinutes', 'Length of a walkthrough', 15, 240, 5, 'minutes'),
      f('noticeHours', 'Notice you need for a booking', 0, 336, 1, 'hours'),
      f('cancelHours', 'Customers can cancel online until', 0, 336, 1, 'hours before'),
      f('windowDays', 'How far ahead customers can book', 7, 180, 1, 'days'),
    ],
  },
];

export const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const toClock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
function fromClock(time: string): number {
  const m = /^(\d{2}):(\d{2})/.exec(time);
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
}
const lines = (value: FormDataEntryValue | null) => [...new Set(String(value ?? '').split('\n').map((x) => x.trim()).filter(Boolean))];

export function parseSettings(form: FormData, current: Settings): { ok: true; value: Settings } | { ok: false; error: string } {
  const value = structuredClone(current);
  for (const field of settingsFields.flatMap((g) => g.fields)) {
    const text = String(form.get(field.name) ?? '').trim();
    const n = Number(text);
    // Dividing by a decimal step isn't exact, so allow a tiny difference.
    const steps = n / field.step;
    if (!text || !(n >= field.min && n <= field.max) || Math.abs(steps - Math.round(steps)) > 1e-6) {
      return { ok: false, error: `“${field.label}” needs a number from ${field.min} to ${field.max}.` };
    }
    const path = field.name.split('.');
    const last = path.pop()!;
    (path.reduce<unknown>((o, key) => (o as Record<string, unknown>)[key], value) as Record<string, number>)[last] = n;
  }
  for (const { low, high } of Object.values(value.ranges)) {
    if (high < low) return { ok: false, error: 'A price range can’t end lower than it starts.' };
  }
  value.hours = weekdays.map((_, i) => (form.get(`open${i}`) ? { open: fromClock(String(form.get(`from${i}`))), close: fromClock(String(form.get(`to${i}`))) } : null));
  const badDay = value.hours.findIndex((h) => h && !(h.close > h.open));
  if (badDay >= 0) return { ok: false, error: `${weekdays[badDay]} needs a closing time after its opening time.` };

  value.daysOff = lines(form.get('daysOff')).sort();
  const badDate = value.daysOff.find((d) => !isDate(d));
  if (badDate) return { ok: false, error: `“${badDate}” isn’t a date. Write days off like 2027-07-04.` };
  value.towns = lines(form.get('towns')).map((x) => x.slice(0, 80));
  if (!value.towns.length) return { ok: false, error: 'List at least one town.' };
  value.autoApprove = form.get('autoApprove') !== null;
  value.confirmed = form.get('confirmed') !== null;
  return { ok: true, value };
}
