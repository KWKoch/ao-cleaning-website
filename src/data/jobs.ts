export interface Job {
  slug: string;
  title: string;
  /** Shown on the careers page and open for applications. */
  open: boolean;
  /**
   * PLACEHOLDER SWITCH. False until the owner has agreed the pay, the
   * employee (W-2) arrangement, the hours and the towns below. While false,
   * the page is hidden from search engines and shows a "draft" note.
   */
  confirmed: boolean;
  datePosted: string;
  pay: { min: number; max: number; later: string };
  employment: { label: string; google: ('FULL_TIME' | 'PART_TIME')[] };
  hours: string;
  towns: string[];
  summary: string;
  duties: string[];
  needs: string[];
}

// Pay, W-2 status, hours and towns are assumptions from the hiring standards plan.
// One role covers every service. Oregon asks for a Property Services Contractor
// License before a company employs people for commercial cleaning.
export const jobs: Job[] = [
  {
    slug: 'cleaner',
    title: 'Cleaner',
    open: true,
    confirmed: false,
    datePosted: '2026-12-27',
    pay: { min: 18, max: 19, later: '$20 an hour after your 90-day review' },
    employment: { label: 'Part-time employee (W-2)', google: ['PART_TIME'] },
    hours: 'Between 8 a.m. and 5 p.m., Monday to Saturday',
    towns: ['Salem', 'Keizer'],
    summary: 'Clean homes, offices and newly built spaces with a small crew. No experience needed: we train you, and training is paid.',
    duties: [
      'Clean homes room by room from a checklist',
      'Get homes ready for a move, a sale or listing photos',
      'Clean offices, studios and shared spaces',
      'Clear dust and debris after construction, from the rough clean to the final one',
      'Use non-toxic products safely, following the label',
      'Look after each customer’s space, belongings, pets and keys',
    ],
    needs: [
      'You arrive on time, and tell us early if something goes wrong',
      'You are honest, including about mistakes',
      'You have a dependable way to get to jobs in our area',
      'You can stand, bend, reach, climb stairs and carry supplies during a shift, with reasonable accommodation if you need it',
    ],
  },
];

export const openJobs = jobs.filter((j) => j.open);
export const payRange = (j: Job) => `$${j.pay.min}–$${j.pay.max} an hour`;
