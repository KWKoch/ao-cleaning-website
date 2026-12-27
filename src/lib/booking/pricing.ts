import { findService, type ServiceSlug } from './services';
import type { ExtraKey, Frequency, Settings } from './settings';

export interface Job {
  service: string;
  sqft: number;
  frequency?: string;
  extras?: string[];
  /** Cleaner-hours, when the customer books by the hour. */
  hours?: number;
  stage?: string;
}
/** minutes is the length of the calendar slot. */
interface Slot { visit: 'clean' | 'walkthrough'; minutes: number }
export type Estimate = Slot & (
  | { kind: 'fixed'; price: number; cleanerHours: number; atMinimum: boolean; discount: number }
  | { kind: 'range'; low: number; high: number }
  | { kind: 'none' }
);

const nearest5 = (n: number) => Math.round(n / 5) * 5;

export function estimate(s: Settings, job: Job): Estimate {
  const service = findService(job.service)!;
  const walkthrough: Slot = { visit: 'walkthrough', minutes: s.walkthroughMinutes };

  if (!(service.slug in s.speeds)) {
    // Only final construction cleans have a published range to go by.
    if (job.stage === 'rough') return { kind: 'none', ...walkthrough };
    const { low, high } = s.ranges[service.slug as keyof Settings['ranges']];
    return { kind: 'range', low: nearest5(job.sqft * low), high: nearest5(job.sqft * high), ...walkthrough };
  }

  const byHour = job.hours !== undefined;
  const extras = byHour || !service.extras ? [] : (job.extras ?? []).map((key) => s.extras[key as ExtraKey]);
  const baseHours = byHour
    ? Math.max(job.hours!, s.minimumHours)
    : job.sqft / s.speeds[service.slug as Exclude<ServiceSlug, keyof Settings['ranges']>];
  const frequency = (service.repeats && job.frequency) || 'once';
  const discount = frequency === 'once' ? 0 : s.discounts[frequency as Exclude<Frequency, 'once'>];
  const full = Math.max(baseHours * s.hourlyRate, s.minimum);

  const price = nearest5(full * (1 - discount / 100)) + extras.reduce((sum, e) => sum + e.price, 0);
  const cleanerHours = baseHours + extras.reduce((sum, e) => sum + e.minutes, 0) / 60;
  const minutes = Math.ceil((cleanerHours * 60) / s.crewSize / 30) * 30;
  const longestDay = Math.max(0, ...s.hours.map((h) => (h ? h.close - h.open : 0)));
  return {
    kind: 'fixed', price, cleanerHours, discount, atMinimum: baseHours * s.hourlyRate < s.minimum,
    // Too big for one day: someone looks first, then agrees the days.
    ...(minutes > longestDay ? walkthrough : { visit: 'clean' as const, minutes }),
  };
}
