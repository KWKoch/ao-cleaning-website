import { showcase } from '../../data/showcase';

export type Frequency = 'once' | 'weekly' | 'biweekly' | 'monthly';
export type ExtraKey = 'oven' | 'fridge' | 'windows' | 'pets';
export interface OpenHours { open: number; close: number }

export interface Settings {
  /** False until the owner has checked the prices. Pages then say they are samples. */
  confirmed: boolean;
  hourlyRate: number;
  minimum: number;
  /** Square feet one cleaner cleans in an hour. */
  speeds: Record<'house-cleaning' | 'move-out-cleaning' | 'real-estate-cleaning', number>;
  /** How many times as long a deep house clean takes as a standard one. */
  deepTimes: number;
  /** Dollars per square foot for one visit, lowest and highest. */
  ranges: Record<'construction-cleaning' | 'construction-rough' | 'commercial-cleaning', { low: number; high: number }>;
  /** Percent off. */
  discounts: Record<Exclude<Frequency, 'once'>, number>;
  extras: Record<ExtraKey, { price: number; minutes: number }>;
  crewSize: number;
  /** How many jobs can run at the same time. */
  crews: number;
  travelMinutes: number;
  walkthroughMinutes: number;
  noticeHours: number;
  cancelHours: number;
  /** How many days ahead customers can book. */
  windowDays: number;
  /** Sunday first. Minutes after midnight, or null when closed. */
  hours: (OpenHours | null)[];
  daysOff: string[];
  autoApprove: boolean;
  towns: string[];
}

const day: OpenHours = { open: 8 * 60, close: 17 * 60 };

/**
 * PLACEHOLDERS. These come from the growth plan's assumptions and the owner has
 * not confirmed them. She changes them at /admin/settings, which saves over
 * this list; there is no need to edit this file.
 */
export const defaultSettings: Settings = {
  confirmed: showcase,
  hourlyRate: 50,
  minimum: 150,
  speeds: { 'house-cleaning': 400, 'move-out-cleaning': 250, 'real-estate-cleaning': 300 },
  deepTimes: 1.5,
  // Checked against other cleaning companies in December 2026. Commercial rates
  // are usually published per month: Portland's $0.10 to $0.20 per sq ft a month
  // for one visit a week is about $0.03 to $0.05 a visit.
  ranges: {
    'construction-cleaning': { low: 0.2, high: 0.6 },
    'construction-rough': { low: 0.1, high: 0.4 },
    'commercial-cleaning': { low: 0.03, high: 0.05 },
  },
  discounts: { weekly: 15, biweekly: 10, monthly: 5 },
  // The plan names these extras but gives no prices. These are the hourly rate
  // times a guess at how long each takes.
  extras: {
    oven: { price: 25, minutes: 30 },
    fridge: { price: 25, minutes: 30 },
    windows: { price: 50, minutes: 60 },
    pets: { price: 25, minutes: 30 },
  },
  crewSize: 2,
  crews: 1,
  travelMinutes: 30,
  walkthroughMinutes: 30,
  noticeHours: 24,
  cancelHours: 24,
  windowDays: 60,
  hours: [null, day, day, day, day, day, day],
  daysOff: [],
  autoApprove: false,
  towns: ['Salem', 'Keizer'],
};

