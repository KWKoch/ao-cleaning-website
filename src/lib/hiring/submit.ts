import type { EmailEnv } from '../server/email';
import { sendEmail } from '../server/email';
import { deleteFile, putFile } from '../server/files';
import { underLimit } from '../server/limits';
import { parseApplication, type Errors } from './application.ts';
import { applicantReply, ownerAlert } from './emails.ts';
import { addApplication } from './store.ts';

interface HiringEnv extends EmailEnv { FILES: KVNamespace; OWNER_EMAIL: string; SITE_URL: string }

/** Checks, saves and announces one application. `address` is the visitor's IP address. */
export async function submitApplication(env: HiringEnv, form: FormData, address: string): Promise<{ status: 200 | 400 | 429; errors?: Errors }> {
  const parsed = await parseApplication(form);
  if (!parsed.ok) return parsed.spam ? { status: 200 } : { status: 400, errors: parsed.errors };
  // The second limit protects the owner's inbox and email quota from a flood.
  if (!(await underLimit(env.DB, 'application', address, 5, 60)) || !(await underLimit(env.DB, 'application', 'everyone', 40, 60)))
    return { status: 429 };

  const { resume, ...answers } = parsed.value;
  const saved = resume && { key: `resumes/${crypto.randomUUID()}`, name: resume.name };
  if (resume && saved) await putFile(env.FILES, saved.key, resume);
  const added = await addApplication(env.DB, parsed.value, saved);
  if (added.status === 'duplicate') {
    if (saved) await deleteFile(env.FILES, saved.key);
    return { status: 200 };
  }

  const details = { ...answers, id: added.id, resumeName: saved?.name ?? null };
  await Promise.all([
    sendEmail(env, { to: env.OWNER_EMAIL, replyTo: answers.email, ...ownerAlert(details, env.SITE_URL) }),
    sendEmail(env, { to: answers.email, replyTo: env.OWNER_EMAIL, ...applicantReply(details) }),
  ]);
  return { status: 200 };
}
