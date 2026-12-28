import { openJobs } from '../../data/jobs.ts';
import { addDays, isDate, localNow } from '../booking/schedule';
import { isTrapped } from '../server/limits';
import * as options from './options.ts';

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;

export interface Reference { name: string; relation: string; phone: string }
export interface Application {
  job: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  town: string;
  days: string[];
  times: string[];
  experience: string;
  transportation: string;
  /** The first day they could work, as 2027-01-31. */
  availableBy: string;
  references: Reference[];
  about: string;
  resume: File | null;
}
type Field = Exclude<keyof Application, 'references'> | `ref${1 | 2}${'Name' | 'Relation' | 'Phone'}`;
export type Errors = Partial<Record<Field, string>>;
export type Result = { ok: true; value: Application } | { ok: false; spam: boolean; errors: Errors };

// Never add age, birth date, school dates, criminal history or past pay here:
// Oregon limits asking for them on an application.
export async function parseApplication(form: FormData, today = localNow().date): Promise<Result> {
  const errors: Errors = {};
  const text = (key: Field, max: number, missing?: string) => {
    const raw = form.get(key);
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (!value && missing) errors[key] = missing;
    else if (value.length > max) errors[key] = `Please keep this under ${max} characters.`;
    return value;
  };
  const pick = (key: Field, allowed: string[], missing: string) => {
    const value = text(key, 100, missing);
    if (value && !allowed.includes(value)) errors[key] = missing;
    return value;
  };
  const pickMany = (key: Field, allowed: string[], missing: string) => {
    const values = [...new Set(form.getAll(key).map(String))];
    if (!values.length || values.some((v) => !allowed.includes(v))) errors[key] = missing;
    return values;
  };

  const reference = (n: 1 | 2): Reference => ({
    name: text(`ref${n}Name`, 80, 'Please enter their name.'),
    relation: text(`ref${n}Relation`, 80, 'Please tell us how you know them.'),
    phone: text(`ref${n}Phone`, 30, 'Please enter their phone number.'),
  });

  const value: Application = {
    job: pick('job', openJobs.map((j) => j.slug), 'This job is no longer open.'),
    firstName: text('firstName', 80, 'Please enter your first name.'),
    lastName: text('lastName', 80, 'Please enter your last name.'),
    phone: text('phone', 30, 'Please enter your phone number.'),
    email: text('email', 254, 'Please enter your email address.').toLowerCase(),
    town: text('town', 80, 'Please enter the town you live in.'),
    days: pickMany('days', options.days, 'Please choose at least one day.'),
    times: pickMany('times', options.times, 'Please choose at least one time of day.'),
    experience: pick('experience', options.experience, 'Please choose the closest answer.'),
    transportation: pick('transportation', options.transportation, 'Please choose how you would get to jobs.'),
    availableBy: text('availableBy', 10, 'Please choose the first day you could work.'),
    references: [reference(1), reference(2)],
    about: text('about', 2000),
    resume: null,
  };
  if (value.email && !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(value.email))
    errors.email = 'Please check your email address.';
  if (value.availableBy && !(isDate(value.availableBy) && value.availableBy >= today && value.availableBy <= addDays(today, 365)))
    errors.availableBy = 'Please choose a date from today to a year from now.';

  const seen = new Set<string>();
  for (const [key, phone] of [['phone', value.phone], ['ref1Phone', value.references[0].phone], ['ref2Phone', value.references[1].phone]] as const) {
    if (!phone) continue;
    const digits = phone.replace(/[\s().-]/g, '').replace(/^\+?1(?=\d{10}$)/, '');
    if (!/^\d{10}$/.test(digits)) errors[key] = 'Please enter a 10-digit phone number.';
    else if (seen.has(digits)) errors[key] = 'Please give a different number for each person.';
    seen.add(digits);
  }

  const file = form.get('resume');
  if (file instanceof File && file.size > 0) {
    const resume = await readResume(file);
    if (typeof resume === 'string') errors.resume = resume;
    else value.resume = resume;
  }

  const spam = isTrapped(form);
  if (spam || Object.keys(errors).length) return { ok: false, spam, errors };
  return { ok: true, value };
}

const kinds = [
  { ext: 'pdf', type: 'application/pdf', magic: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  { ext: 'docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', magic: [0x50, 0x4b, 0x03, 0x04] },
  { ext: 'doc', type: 'application/msword', magic: [0xd0, 0xcf, 0x11, 0xe0] },
];

async function readResume(file: File): Promise<File | string> {
  if (file.size > MAX_RESUME_BYTES) return 'Please choose a file under 5 MB.';
  const kind = kinds.find((k) => file.name.toLowerCase().endsWith(`.${k.ext}`));
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Check the contents too, because a file name proves nothing.
  if (!kind || !kind.magic.every((b, i) => bytes[i] === b)) return 'Please choose a PDF or Word file.';
  const base = file.name.split(/[/\\]/).pop()!.replace(/\.[^.]+$/, '');
  const safe = base.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 80) || 'resume';
  return new File([bytes], `${safe}.${kind.ext}`, { type: kind.type });
}
