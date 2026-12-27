// What each service asks the customer. The forms, the checks on the server, the
// emails and the owner's pages are all built from this list.
export type ServiceSlug =
  | 'house-cleaning' | 'move-out-cleaning' | 'real-estate-cleaning' | 'construction-cleaning' | 'commercial-cleaning';

export interface Field {
  name: string;
  label: string;
  type: 'number' | 'select' | 'date' | 'text';
  hint?: string;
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
  /** Square feet to choose from. */
  sizes: number[];
  /** Asked for the rough price, after the size. Keep this short. */
  quick: Field[];
  /** Asked when the customer picks a time. */
  visit: Field[];
  photoTip: string;
}

export const frequencyLabels = {
  once: 'One time', weekly: 'Every week', biweekly: 'Every 2 weeks', monthly: 'Every 4 weeks',
} as const;
/** Days between repeat visits. Four weeks keeps the same day of the week. */
export const frequencyDays = { weekly: 7, biweekly: 14, monthly: 28 } as const;

export const extraLabels = {
  oven: 'Inside the oven', fridge: 'Inside the fridge', windows: 'Interior windows', pets: 'Heavy pet hair',
} as const;

export const sizeField: Field = { name: 'sqft', label: 'Square feet', type: 'number', min: 100, max: 100000 };
const homes = [750, 1000, 1250, 1500, 1750, 2000, 2500, 3000, 3500, 4000, 5000, 6000];
const workplaces = [1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 30000, 50000];

const bathrooms: Field = { name: 'bathrooms', label: 'Bathrooms', type: 'number', min: 0, max: 30 };

export const services: Service[] = [
  {
    slug: 'house-cleaning', title: 'House cleaning', extras: true,
    text: 'A one-time clean, or the same time every week, two weeks or month.',
    sizes: homes,
    quick: [
      { name: 'level', label: 'Level of clean', type: 'select', options: [['standard', 'Standard, for a home that’s cleaned regularly'], ['deep', 'Deep, for a first visit or built-up dirt']] },
      { name: 'frequency', label: 'How often', type: 'select', options: Object.entries(frequencyLabels) },
    ],
    visit: [
      { name: 'bedrooms', label: 'Bedrooms', type: 'number', min: 0, max: 30 },
      bathrooms,
      { name: 'pets', label: 'Pets', type: 'select', options: [['none', 'No pets'], ['cats', 'Cats'], ['dogs', 'Dogs'], ['both', 'Cats and dogs'], ['other', 'Other pets']] },
    ],
    photoTip: 'The kitchen, the bathrooms and any trouble spots help most.',
  },
  {
    slug: 'move-out-cleaning', title: 'Move-out cleaning', extras: true,
    text: 'A deep clean before you hand back the keys or new people move in.',
    sizes: homes,
    quick: [],
    visit: [
      bathrooms,
      { name: 'contents', label: 'Will it be empty?', type: 'select', options: [['empty', 'Yes, empty'], ['furnished', 'No, furniture will be there']] },
      { name: 'deadline', label: 'Finish by', type: 'date', deadline: 'on', hint: 'We’ll only show times on or before this day.' },
      { name: 'keys', label: 'How do we get in?', type: 'text', hint: 'For example, someone meets us there or the property manager has the key. Please don’t type door codes.' },
    ],
    photoTip: 'The kitchen, the bathrooms and any trouble spots help most.',
  },
  {
    slug: 'real-estate-cleaning', title: 'Real estate listing', extras: true,
    text: 'Ready for photos, showings and open houses.',
    sizes: homes,
    quick: [],
    visit: [
      { name: 'photoDate', label: 'Photo or showing date', type: 'date', deadline: 'before', hint: 'We’ll only show times before this day.' },
      { name: 'agent', label: 'Agent’s name and phone', type: 'text' },
      { name: 'access', label: 'How do we get in?', type: 'text', hint: 'For example, a lockbox. Please don’t type the code.' },
    ],
    photoTip: 'The kitchen, the bathrooms and any trouble spots help most.',
  },
  {
    slug: 'construction-cleaning', title: 'Construction cleaning',
    text: 'Rough and final cleans. See a price range, then book a walkthrough.',
    sizes: workplaces,
    quick: [
      { name: 'stage', label: 'Which clean', type: 'select', options: [['final', 'Final clean, ready to move in'], ['rough', 'Rough clean, while work goes on']] },
    ],
    visit: [
      { name: 'finishDate', label: 'When will building work finish?', type: 'date' },
      { name: 'siteContact', label: 'Site contact’s name and phone', type: 'text' },
    ],
    photoTip: 'Photos matter most here: dust, debris, windows and floors decide the price.',
  },
  {
    slug: 'commercial-cleaning', title: 'Commercial cleaning',
    text: 'Offices, studios and shared spaces. See a price range, then book a walkthrough.',
    sizes: workplaces,
    quick: [
      { name: 'space', label: 'Type of space', type: 'select', options: [['office', 'Office'], ['studio', 'Studio'], ['shop', 'Shop'], ['shared', 'Shared building space'], ['other', 'Something else']] },
      { name: 'visits', label: 'How often', type: 'select', options: [['1', 'Once a week'], ['2', 'Twice a week'], ['3', '3 times a week'], ['5', '5 times a week'], ['7', 'Every day']] },
    ],
    visit: [
      { name: 'restrooms', label: 'Restrooms', type: 'number', min: 0, max: 100 },
      { name: 'afterHours', label: 'Can we clean after hours?', type: 'select', options: [['yes', 'Yes'], ['no', 'No, only during the day'], ['unsure', 'Not sure yet']] },
    ],
    photoTip: 'Photos matter most here: restrooms, kitchens and floors decide the price.',
  },
];

export const findService = (slug?: string) => services.find((s) => s.slug === slug);
