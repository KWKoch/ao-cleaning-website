import type { Application } from './application.ts';
import { REPLY_SUBJECT } from './emails.ts';

export const stages = ['New', 'Phone call', 'Interview', 'Offer', 'Hired', 'Not now'] as const;
export type Stage = (typeof stages)[number];

export interface SavedApplication extends Omit<Application, 'resume'> {
  id: string;
  createdAt: string;
  stage: Stage;
  resumeKey: string | null;
  resumeName: string | null;
}
export interface Note { createdAt: string; text: string }
export interface SavedResume { key: string; name: string }

const hoursBefore = (now: Date, hours: number) => new Date(now.getTime() - hours * 3600_000).toISOString();

export async function addApplication(db: D1Database, a: Application, resume: SavedResume | null, now = new Date()) {
  const again = await db.prepare('SELECT id FROM applications WHERE email = ? AND job = ? AND created_at > ?')
    .bind(a.email, a.job, hoursBefore(now, 24)).first<{ id: string }>();
  if (again) return { status: 'duplicate' as const };
  const id = crypto.randomUUID();
  await db.prepare(`INSERT INTO applications
    (id, created_at, job, first_name, last_name, phone, email, town, days, times, experience, transportation, about, resume_key, resume_name, available_by, refs)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, now.toISOString(), a.job, a.firstName, a.lastName, a.phone, a.email, a.town, JSON.stringify(a.days), JSON.stringify(a.times),
      a.experience, a.transportation, a.about, resume?.key ?? null, resume?.name ?? null, a.availableBy, JSON.stringify(a.references))
    .run();
  return { status: 'added' as const, id };
}

type Row = Record<string, string | null>;
const fromRow = (r: Row) => ({
  id: r.id, createdAt: r.created_at, job: r.job, stage: r.stage, firstName: r.first_name, lastName: r.last_name,
  phone: r.phone, email: r.email, town: r.town, days: JSON.parse(r.days!), times: JSON.parse(r.times!),
  experience: r.experience, transportation: r.transportation, about: r.about,
  availableBy: r.available_by, references: JSON.parse(r.refs!),
  resumeKey: r.resume_key, resumeName: r.resume_name,
}) as SavedApplication;

export async function listApplications(db: D1Database): Promise<SavedApplication[]> {
  const { results } = await db.prepare('SELECT * FROM applications ORDER BY created_at DESC').all<Row>();
  return results.map(fromRow);
}

export async function getApplication(db: D1Database, id: string): Promise<(SavedApplication & { history: Note[] }) | null> {
  const row = await db.prepare('SELECT * FROM applications WHERE id = ?').bind(id).first<Row>();
  if (!row) return null;
  const { results } = await db.prepare('SELECT created_at, text FROM application_notes WHERE application_id = ? ORDER BY id DESC').bind(id).all<Row>();
  return { ...fromRow(row), history: results.map((n) => ({ createdAt: n.created_at!, text: n.text! })) };
}

const insertNote = (db: D1Database, id: string, text: string, now: Date) =>
  db.prepare('INSERT INTO application_notes (application_id, created_at, text) VALUES (?, ?, ?)').bind(id, now.toISOString(), text);

export async function moveTo(db: D1Database, id: string, stage: string, now = new Date()): Promise<boolean> {
  if (!(stages as readonly string[]).includes(stage)) return false;
  const current = await db.prepare('SELECT stage FROM applications WHERE id = ?').bind(id).first<{ stage: string }>();
  if (!current) return false;
  if (current.stage === stage) return true;
  await db.batch([
    db.prepare('UPDATE applications SET stage = ? WHERE id = ?').bind(stage, id),
    insertNote(db, id, `Moved from ${current.stage} to ${stage}`, now),
  ]);
  return true;
}

export async function addNote(db: D1Database, id: string, text: string, now = new Date()) {
  const note = text.trim().slice(0, 4000);
  if (note) await insertNote(db, id, note, now).run();
}

/**
 * Deletes the person's record, notes and the site's copies of the emails about
 * them. Returns the key of their résumé, which the caller must delete too.
 */
export async function deleteApplication(db: D1Database, id: string): Promise<string | null> {
  const row = await db.prepare('SELECT email, resume_key FROM applications WHERE id = ?').bind(id).first<{ email: string; resume_key: string | null }>();
  if (!row) return null;
  await db.batch([
    db.prepare('DELETE FROM emails WHERE instr(body, ?) > 0 OR (to_address = ? AND subject = ?)').bind(`/admin/hiring/${id}`, row.email, REPLY_SUBJECT),
    db.prepare('DELETE FROM application_notes WHERE application_id = ?').bind(id),
    db.prepare('DELETE FROM applications WHERE id = ?').bind(id),
  ]);
  return row.resume_key;
}
