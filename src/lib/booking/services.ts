// What each service asks the customer. The form, the checks on the server, the
// emails and the owner's pages are all built from this list.
export type ServiceSlug =
  | 'house-cleaning' | 'move-out-cleaning' | 'real-estate-cleaning' | 'construction-cleaning' | 'commercial-cleaning';

export interface Field {
  name: string;
  label: string;
  type: 'number' | 'select' | 'date' | 'text';
  hint?: string;
  required?: boolean;
  min?: number;
  max?: number;
  options?: [value: string, label: string][];
  /** The cleaning must be finished before this date, or on it. */
  deadline?: 'before' | 'on';
}

export interface Service {
  slug: ServiceSlug;
  title: string;
  text: string;
  extras?: boolean;
  repeats?: boolean;
  fields: Field[];
}

export const MIN_SQFT = 100;
export const MAX_SQFT = 100000;

const sqft: Field = {
  name: 'sqft', label: 'Square feet', type: 'number', required: true, min: MIN_SQFT, max: MAX_SQFT,
  hint: 'A close guess is fine. A listing or lease usually says.',
};
const bathrooms: Field = { name: 'bathrooms', label: 'Bathrooms', type: 'number', required: true, min: 0, max: 30 };

export const services: Service[] = [
  {
    slug: 'house-cleaning', title: 'House cleaning', extras: true, repeats: true,
    text: 'A one-time clean, or the same time every week, two weeks or month.',
    fields: [
      sqft,
      { name: 'bedrooms', label: 'Bedrooms', type: 'number', required: true, min: 0, max: 30 },
      bathrooms,
      { name: 'pets', label: 'Pets', type: 'select', required: true, options: [['none', 'No pets'], ['cats', 'Cats'], ['dogs', 'Dogs'], ['both', 'Cats and dogs'], ['other', 'Other pets']] },
    ],
  },
  {
    slug: 'move-out-cleaning', title: 'Move-out cleaning', extras: true,
    text: 'A deep clean before you hand back the keys or new people move in.',
    fields: [
      sqft,
      bathrooms,
      { name: 'contents', label: 'Will it be empty?', type: 'select', required: true, options: [['empty', 'Yes, empty'], ['furnished', 'No, furniture will be there']] },
      { name: 'deadline', label: 'Finish by', type: 'date', required: true, deadline: 'on', hint: 'We’ll only show times on or before this day.' },
      { name: 'keys', label: 'How do we get in?', type: 'text', required: true, hint: 'For example, someone meets us there or the property manager has the key. Please don’t type door codes.' },
    ],
  },
  {
    slug: 'real-estate-cleaning', title: 'Real estate listing', extras: true,
    text: 'Ready for photos, showings and open houses.',
    fields: [
      sqft,
      { name: 'photoDate', label: 'Photo or showing date', type: 'date', required: true, deadline: 'before', hint: 'We’ll only show times before this day.' },
      { name: 'agent', label: 'Agent’s name and phone', type: 'text', required: true },
      { name: 'access', label: 'How do we get in?', type: 'text', required: true, hint: 'For example, a lockbox. Please don’t type the code.' },
    ],
  },
  {
    slug: 'construction-cleaning', title: 'Construction cleaning',
    text: 'Rough and final cleans. See a price range, then book a walkthrough.',
    fields: [
      sqft,
      { name: 'stage', label: 'Which clean?', type: 'select', required: true, options: [['final', 'Final clean'], ['rough', 'Rough clean']] },
      { name: 'finishDate', label: 'When will building work finish?', type: 'date', required: true },
      { name: 'siteContact', label: 'Site contact’s name and phone', type: 'text', required: true },
    ],
  },
  {
    slug: 'commercial-cleaning', title: 'Commercial cleaning',
    text: 'Offices, studios and shared spaces. See a price range, then book a walkthrough.',
    fields: [
      sqft,
      { name: 'space', label: 'Type of space', type: 'select', required: true, options: [['office', 'Office'], ['studio', 'Studio'], ['shop', 'Shop'], ['shared', 'Shared building space'], ['other', 'Something else']] },
      { name: 'restrooms', label: 'Restrooms', type: 'number', required: true, min: 0, max: 100 },
      { name: 'visits', label: 'Visits per week', type: 'number', required: true, min: 1, max: 7 },
      { name: 'afterHours', label: 'Can we clean after hours?', type: 'select', required: true, options: [['yes', 'Yes'], ['no', 'No, only during the day'], ['unsure', 'Not sure yet']] },
    ],
  },
];

export const findService = (slug?: string) => services.find((s) => s.slug === slug);

export const extraLabels = {
  oven: 'Inside the oven', fridge: 'Inside the fridge', windows: 'Interior windows', pets: 'Heavy pet hair',
} as const;

export const frequencyLabels = {
  once: 'One time', weekly: 'Every week', biweekly: 'Every 2 weeks', monthly: 'Every 4 weeks',
} as const;
/** Days between repeat visits. Four weeks keeps the same day of the week. */
export const frequencyDays = { weekly: 7, biweekly: 14, monthly: 28 } as const;
