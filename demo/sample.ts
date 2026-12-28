// Made-up customers, messages and applicants, entered through the site's own
// forms so they look exactly like real ones.
import { addDays, localNow } from '../src/lib/booking/schedule';
import { lastDay, parseJob } from '../src/lib/booking/request';
import { defaultSettings } from '../src/lib/booking/settings';

type Values = Record<string, string | string[] | File | File[]>;
type Send = (path: string, values?: Values) => Promise<Response>;

const customer = (name: string, n: number, address: string, town = 'Salem') =>
  ({ name, email: `${name.split(' ')[0].toLowerCase()}@example.com`, phone: `(503) 555-01${n}`, address, town });

export function toForm(values: Values): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(values)) for (const v of [value].flat()) form.append(name, v);
  return form;
}

const resume = () => new File(['%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj '
  + '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 120]/Contents 4 0 R/Resources<</Font<</F<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>>>endobj '
  + '4 0 obj<</Length 52>>stream\nBT /F 14 Tf 20 60 Td (Morgan Ellery, house cleaner) Tj ET\nendstream endobj\ntrailer<</Root 1 0 R>>'], 'Morgan Ellery.pdf', { type: 'application/pdf' });

/** Fills an empty database. `applicants` returns the applications, oldest first. `photos` go with the estimates. */
export async function addSamples(send: Send, applicants: () => Promise<string[]>, photos: File[]) {
  const today = localNow().date;
  const ok = async (sent: Promise<Response>) => {
    const res = await sent;
    if (res.status >= 400) throw new Error(`Sample data refused: ${res.status} ${await res.text()}`);
    return res;
  };

  /** Asks for an estimate. Returns its token. */
  async function ask(values: Values) {
    const { url } = await (await ok(send('/api/estimate', values))).json() as { url: string };
    return url.split('/').pop()!;
  }
  async function book(job: Values, visit: Values, days: number) {
    const priced = parseJob(toForm(job), defaultSettings);
    if (!priced.ok) throw new Error(JSON.stringify(priced.errors));
    const { estimate, service } = priced.value;
    const estimateToken = await ask({ ...job, name: visit.name, contact: visit.email, notes: visit.notes ?? '' });
    const until = lastDay(toForm(visit), service) ?? '';
    const open = await (await ok(send(`/api/slots?minutes=${estimate.minutes}&until=${until}`))).json() as { days: { date: string; starts: number[] }[] };
    const day = open.days.find((d) => d.date >= addDays(today, days)) ?? open.days[0];
    await ok(send('/api/book', { ...visit, estimate: estimateToken, date: day.date, start: String(day.starts[0]) }));
  }

  await book({ service: 'house-cleaning', sqft: '1500', level: 'standard', frequency: 'biweekly', extras: 'fridge' },
    { bedrooms: '3', bathrooms: '2', pets: 'dogs', ...customer('Dana Whitlock', 10, '1482 Juniper Bend Ln'), notes: 'The dog stays in the yard.' }, 2);
  await book({ service: 'house-cleaning', sqft: '1250', level: 'standard', frequency: 'monthly' },
    { bedrooms: '2', bathrooms: '1', pets: 'none', ...customer('Lee Okafor', 11, '905 Mill Terrace Way') }, 3);
  await book({ service: 'move-out-cleaning', sqft: '1000' },
    { bathrooms: '1', contents: 'empty', deadline: addDays(today, 12), keys: 'The property manager will meet you.', ...customer('Robin Castellano', 12, '3310 Orchard Bend Ct', 'Keizer') }, 4);
  await book({ service: 'real-estate-cleaning', sqft: '2000', photos: photos.slice(0, 1) },
    { photoDate: addDays(today, 14), agent: 'Alex Brenner, (503) 555-0113', access: 'Lockbox by the front door.', ...customer('Alex Brenner', 13, '2275 Heron Park Dr') }, 6);
  for (const id of [1, 2]) await ok(send(`/admin/estimates/${id}`, { action: 'price', final: id === 1 ? '195' : '165', reply: '' }));
  for (const id of [1, 2]) await ok(send(`/admin/bookings/${id}`, { action: 'approve' }));

  await ask({ service: 'house-cleaning', sqft: '2000', level: 'deep', frequency: 'biweekly', name: 'Priya Raman', contact: 'priya@example.com',
    notes: 'It has been about a year since the last proper clean.', photos });
  await ask({ service: 'commercial-cleaning', sqft: '3000', space: 'office', frequency: 'weekly', restrooms: '2', afterHours: 'yes', address: '640 Cannery Row Ct, Salem',
    name: 'Noor Hadley', contact: 'noor@example.com' });
  await ask({ service: 'move-out-cleaning', sqft: '1250', extras: ['oven', 'fridge'], name: 'Marcus Teel', contact: '(503) 555-0118', photos: photos.slice(1, 2) });

  await ok(send('/api/contact', { first: 'Jamie', last: 'Fulton', email: 'jamie@example.com', phone: '(503) 555-0114', interest: 'Commercial',
    message: 'We have a small studio downtown. Could you clean it twice a week in the evening?' }));
  await ok(send('/api/contact', { first: 'Chris', last: 'Nakano', email: 'chris@example.com', message: 'Do you bring your own supplies?' }));

  const apply = (firstName: string, lastName: string, n: number, more: Values) => ok(send('/api/applications', {
    job: 'cleaner', firstName, lastName, phone: `50355501${n}`, email: `${firstName.toLowerCase()}@example.com`, town: 'Salem',
    days: ['Monday', 'Tuesday', 'Thursday'], times: 'Mornings', experience: '1 to 3 years paid', transportation: 'My own vehicle', ...more,
  }));
  await apply('Morgan', 'Ellery', 15, { about: 'I cleaned vacation rentals for two years.', resume: resume() });
  await apply('Taylor', 'Quintero', 16, { town: 'Keizer', times: ['Mornings', 'Afternoons'], experience: 'Cleaned for family or friends', transportation: 'Bus' });
  await apply('Casey', 'Lindqvist', 17, { days: ['Friday', 'Saturday'], experience: 'More than 3 years paid', about: 'Looking for weekend work.' });
  const ids = await applicants();
  await ok(send(`/admin/hiring/${ids[0]}`, { action: 'stage', stage: 'Phone call' }));
  await ok(send(`/admin/hiring/${ids[0]}`, { action: 'note', note: 'Friendly on the phone. Can start in two weeks.' }));
}
