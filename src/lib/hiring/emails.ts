import { jobs } from '../../data/jobs.ts';
import { site } from '../../data/site.ts';
import { dayDate } from './dates.ts';
import type { SavedApplication } from './store.ts';

type Details = Omit<SavedApplication, 'createdAt' | 'stage' | 'resumeKey'>;
export const REPLY_SUBJECT = `We have your application, ${site.name}`;
export const jobTitle = (slug: string) => jobs.find((j) => j.slug === slug)?.title ?? slug;

export function ownerAlert(a: Details, origin: string) {
  return {
    subject: `New application: ${a.firstName} ${a.lastName}, ${jobTitle(a.job)}`,
    text: [
      `${a.firstName} ${a.lastName} applied for ${jobTitle(a.job)}.`,
      '',
      `Phone: ${a.phone}`,
      `Email: ${a.email}`,
      `Town: ${a.town}`,
      `Available by: ${dayDate(a.availableBy)}`,
      `Can work: ${a.days.join(', ')} (${a.times.join(', ').toLowerCase()})`,
      `Experience: ${a.experience}`,
      `Getting to jobs: ${a.transportation}`,
      '',
      'References:',
      ...a.references.map((r) => `${r.name}, ${r.relation}, ${r.phone}`),
      ...(a.about ? ['', a.about] : []),
      ...(a.resumeName ? ['', 'They attached a résumé.'] : []),
      '',
      `Open their application: ${origin}/admin/hiring/${a.id}`,
      'Try to reply within one business day.',
    ].join('\n'),
  };
}

// Anyone can type someone else's address into the form, so this email repeats
// nothing from it except a name that looks like a name.
export function applicantReply(a: Details) {
  const name = /^[\p{L}\p{M}'’-]{1,30}( [\p{L}\p{M}'’-]{1,20})?$/u.test(a.firstName) ? ` ${a.firstName}` : '';
  return {
    subject: REPLY_SUBJECT,
    text: [
      `Hi${name},`,
      '',
      `Thank you for applying for the ${jobTitle(a.job)} job at ${site.name}. We have your application.`,
      '',
      'Next, we read it and contact you about a short phone call.',
      '',
      `Questions, or a new phone number? Email ${site.email} or call ${site.phone}.`,
      'If you did not apply, you can ignore this email.',
      '',
      site.name,
    ].join('\n'),
  };
}
