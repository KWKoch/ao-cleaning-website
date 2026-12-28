import { findService, type ServiceSlug } from './services';
import type { ExtraKey, Frequency, Settings } from './settings';

export interface Job {
  service: string;
  sqft: number;
  level?: string;
  frequency?: string;
  stage?: string;
  extras?: string[];
}

export interface Estimate {
  /** Dollars per visit. Equal when the size and level settle the price. */
  low: number;
  high: number;
  atMinimum: boolean;
  /** Percent off. */
  discount: number;
  visit: 'clean' | 'walkthrough';
  /** Length of the calendar slot. */
  minutes: number;
  /** Missing when the hours depend on a walkthrough. */
  cleanerHours?: number;
  /** Each later visit, when a repeat clean starts with a deep one. */
  later?: { price: number; minutes: number; discount: number };
  /** Commercial dollars per month, when there is more than one visit in it. */
  monthly?: { low: number; high: number };
}

const nearest5 = (n: number) => Math.round(n / 5) * 5;

export function estimate(s: Settings, job: Job): Estimate {
  const service = findService(job.service)!;
  const walkthrough = { visit: 'walkthrough' as const, minutes: s.walkthroughMinutes };

  if (!(service.slug in s.speeds)) {
    const range = s.ranges[job.stage === 'rough' ? 'construction-rough' : service.slug as keyof Settings['ranges']];
    const [low, high] = [range.low, range.high].map((rate) => nearest5(Math.max(job.sqft * rate, s.minimum)));
    const visits = { weekly: 52, biweekly: 26 }[job.frequency ?? ''];
    const month = (n: number) => nearest5((n * visits!) / 12);
    return {
      low, high, discount: 0, atMinimum: job.sqft * range.high <= s.minimum, ...walkthrough,
      ...(visits && { monthly: { low: month(low), high: month(high) } }),
    };
  }

  const deep = service.slug === 'house-cleaning' && job.level === 'deep';
  const repeats = service.slug === 'house-cleaning' && !!job.frequency && job.frequency !== 'once';
  if (deep && repeats) {
    // The deep clean gets the home up to standard; later visits keep it there.
    const { low: price, minutes, discount } = estimate(s, { ...job, level: 'standard', extras: [] });
    return { ...estimate(s, { ...job, frequency: 'once' }), later: { price, minutes, discount } };
  }

  const extras = service.extras ? (job.extras ?? []).map((key) => s.extras[key as ExtraKey]) : [];
  const speed = s.speeds[service.slug as Exclude<ServiceSlug, keyof Settings['ranges']>];
  const baseHours = (job.sqft / speed) * (deep ? s.deepTimes : 1);
  const discount = repeats ? s.discounts[job.frequency as Exclude<Frequency, 'once'>] : 0;
  const full = Math.max(baseHours * s.hourlyRate, s.minimum);

  const price = nearest5(full * (1 - discount / 100)) + extras.reduce((sum, e) => sum + e.price, 0);
  const cleanerHours = baseHours + extras.reduce((sum, e) => sum + e.minutes, 0) / 60;
  const minutes = Math.ceil((cleanerHours * 60) / s.crewSize / 30) * 30;
  const longestDay = Math.max(0, ...s.hours.map((h) => (h ? h.close - h.open : 0)));
  return {
    low: price, high: price, cleanerHours, discount, atMinimum: baseHours * s.hourlyRate < s.minimum,
    // Too big for one day: someone looks first, then agrees the days.
    ...(minutes > longestDay ? walkthrough : { visit: 'clean' as const, minutes }),
  };
}
