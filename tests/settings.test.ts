import { expect, test } from 'vitest';
import { parseSettings, settingsFields } from '../src/lib/booking/settings-form';
import { defaultSettings as s } from '../src/lib/booking/settings';

/** The form as the browser would send it back unchanged. */
const unchanged = () => {
  const f = new FormData();
  for (const group of settingsFields) for (const x of group.fields) f.set(x.name, String(x.get(s)));
  s.hours.forEach((h, i) => {
    if (!h) return;
    f.set(`open${i}`, 'on');
    f.set(`from${i}`, '08:00');
    f.set(`to${i}`, '17:00');
  });
  f.set('towns', s.towns.join('\n'));
  f.set('daysOff', '');
  return f;
};

test('saving without changes keeps every setting', () => {
  expect(parseSettings(unchanged(), s)).toEqual({ ok: true, value: s });
});

test('the owner can change the rate, hours, days off and towns, and confirm the prices', () => {
  const f = unchanged();
  f.set('hourlyRate', '62.50');
  f.set('to6', '12:00');
  f.delete('open1');
  f.set('daysOff', '2027-07-05\n2027-07-04');
  f.set('towns', 'Salem\n\n Keizer \nDallas');
  f.set('confirmed', 'on');
  const r = parseSettings(f, s);
  expect(r).toMatchObject({ ok: true, value: { hourlyRate: 62.5, confirmed: true, daysOff: ['2027-07-04', '2027-07-05'], towns: ['Salem', 'Keizer', 'Dallas'] } });
  expect(r.ok && [r.value.hours[1], r.value.hours[6]]).toEqual([null, { open: 480, close: 720 }]);
});

test.each([
  ['hourlyRate', '0'], ['hourlyRate', 'abc'], ['minimum', '-5'], ['crews', '1.5'], ['discounts.weekly', '101'], ['to2', '07:00'], ['daysOff', 'July 4'], ['towns', ''],
])('%s = %s is refused', (name, value) => {
  const f = unchanged();
  f.set(name, value);
  expect(parseSettings(f, s).ok).toBe(false);
});

test('a range can’t end below where it starts', () => {
  const f = unchanged();
  f.set('ranges.commercial-cleaning.high', '0.02');
  expect(parseSettings(f, s).ok).toBe(false);
});
