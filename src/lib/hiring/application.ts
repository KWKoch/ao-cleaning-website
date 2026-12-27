import { openJobs } from '../../data/jobs.ts';
import * as options from './options.ts';

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;

export interface Resume { name: string; type: string; bytes: Uint8Array }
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
  about: string;
  resume: Resume | null;
}
export type Errors = Partial<Record<keyof Application, string>>;
export type Result = { ok: true; value: Application } | { ok: false; spam: boolean; errors: Errors };

// Never add age, birth date, school dates, criminal history or past pay here:
// Oregon limits asking for them on an application.
export async function parseApplication(form: FormData): Promise<Result> {
  const errors: Errors = {};
  const text = (key: keyof Application, max: number, missing?: string) => {
    const raw = form.get(key);
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (!value && missing) errors[key] = missing;
    else if (value.length > max) errors[key] = `Please keep this under ${max} characters.`;
    return value;
  };
  const pick = (key: keyof Application, allowed: string[], missing: string) => {
    const value = text(key, 100, missing);
    if (value && !allowed.includes(value)) errors[key] = missing;
    return value;
  };
  const pickMany = (key: keyof Application, allowed: string[], missing: string) => {
    const values = [...new Set(form.getAll(key).map(String))];
    if (!values.length || values.some((v) => !allowed.includes(v))) errors[key] = missing;
    return values;
  };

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
    about: text('about', 2000),
    resume: null,
  };
  if (value.email && !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(value.email))
    errors.email = 'Please check your email address.';
  if (value.phone && !/^\+?1?\d{10}$/.test(value.phone.replace(/[\s().-]/g, '')))
    errors.phone = 'Please enter a 10-digit phone number.';

  const file = form.get('resume');
  if (file instanceof File && file.size > 0) {
    const resume = await readResume(file);
    if (typeof resume === 'string') errors.resume = resume;
    else value.resume = resume;
  }

  // A field people can't see. Only bots fill it in.
  const spam = Boolean(form.get('website'));
  if (spam || Object.keys(errors).length) return { ok: false, spam, errors };
  return { ok: true, value };
}

const kinds = [
  { ext: 'pdf', type: 'application/pdf', magic: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  { ext: 'docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', magic: [0x50, 0x4b, 0x03, 0x04] },
  { ext: 'doc', type: 'application/msword', magic: [0xd0, 0xcf, 0x11, 0xe0] },
];

async function readResume(file: File): Promise<Resume | string> {
  if (file.size > MAX_RESUME_BYTES) return 'Please choose a file under 5 MB.';
  const kind = kinds.find((k) => file.name.toLowerCase().endsWith(`.${k.ext}`));
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Check the contents too, because a file name proves nothing.
  if (!kind || !kind.magic.every((b, i) => bytes[i] === b)) return 'Please choose a PDF or Word file.';
  const base = file.name.split(/[/\\]/).pop()!.replace(/\.[^.]+$/, '');
  const safe = base.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 80) || 'resume';
  return { name: `${safe}.${kind.ext}`, type: kind.type, bytes };
}
