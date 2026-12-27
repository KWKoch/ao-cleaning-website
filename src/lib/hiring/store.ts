import type { Application } from './application.ts';

// The parts of Cloudflare's D1Database used here, so tests can run the same SQL on SQLite.
interface Statement {
  bind(...values: unknown[]): Statement;
  all<T>(): Promise<{ results: T[] }>;
  first<T>(): Promise<T | null>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface Database {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<unknown>;
}

export const stages = ['New', 'Phone call', 'Interview', 'Offer', 'Hired', 'Not now'] as const;
export type Stage = (typeof stages)[number];
export const MAX_PER_HOUR = 30;

export interface StoredFile { key: string; name: string; type: string }
export interface SavedApplication extends Omit<Application, 'resume'> {
  id: string;
  createdAt: string;
  stage: Stage;
  resumeKey: string | null;
  resumeName: string | null;
  resumeType: string | null;
}
export interface Note { createdAt: string; text: string }

const hoursBefore = (now: Date, hours: number) => new Date(now.getTime() - hours * 3600_000).toISOString();

export async function addApplication(db: Database, a: Application, resume: StoredFile | null, now = new Date()) {
  const again = await db.prepare('SELECT id FROM applications WHERE email = ? AND job = ? AND created_at > ?')
    .bind(a.email, a.job, hoursBefore(now, 24)).first<{ id: string }>();
  if (again) return { status: 'duplicate' as const };
  const recent = await db.prepare('SELECT count(*) AS n FROM applications WHERE created_at > ?')
    .bind(hoursBefore(now, 1)).first<{ n: number }>();
  if (recent!.n >= MAX_PER_HOUR) return { status: 'busy' as const };

  const id = crypto.randomUUID();
  await db.prepare(`INSERT INTO applications
    (id, created_at, job, first_name, last_name, phone, email, town, days, times, experience, transportation, about, resume_key, resume_name, resume_type)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, now.toISOString(), a.job, a.firstName, a.lastName, a.phone, a.email, a.town, JSON.stringify(a.days), JSON.stringify(a.times),
      a.experience, a.transportation, a.about, resume?.key ?? null, resume?.name ?? null, resume?.type ?? null)
    .run();
  return { status: 'added' as const, id };
}

type Row = Record<string, string | null>;
const fromRow = (r: Row) => ({
  id: r.id, createdAt: r.created_at, job: r.job, stage: r.stage, firstName: r.first_name, lastName: r.last_name,
  phone: r.phone, email: r.email, town: r.town, days: JSON.parse(r.days!), times: JSON.parse(r.times!),
  experience: r.experience, transportation: r.transportation, about: r.about,
  resumeKey: r.resume_key, resumeName: r.resume_name, resumeType: r.resume_type,
}) as SavedApplication;

export async function listApplications(db: Database): Promise<SavedApplication[]> {
  const { results } = await db.prepare('SELECT * FROM applications ORDER BY created_at DESC').all<Row>();
  return results.map(fromRow);
}

export async function getApplication(db: Database, id: string): Promise<(SavedApplication & { history: Note[] }) | null> {
  const row = await db.prepare('SELECT * FROM applications WHERE id = ?').bind(id).first<Row>();
  if (!row) return null;
  const { results } = await db.prepare('SELECT created_at, text FROM application_notes WHERE application_id = ? ORDER BY id DESC').bind(id).all<Row>();
  return { ...fromRow(row), history: results.map((n) => ({ createdAt: n.created_at!, text: n.text! })) };
}

const insertNote = (db: Database, id: string, text: string, now: Date) =>
  db.prepare('INSERT INTO application_notes (application_id, created_at, text) VALUES (?, ?, ?)').bind(id, now.toISOString(), text);

export async function moveTo(db: Database, id: string, stage: string, now = new Date()): Promise<boolean> {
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

export async function addNote(db: Database, id: string, text: string, now = new Date()) {
  const note = text.trim().slice(0, 4000);
  if (note) await insertNote(db, id, note, now).run();
}

/** Deletes the person's record and returns the key of their résumé, which the caller must delete too. */
export async function deleteApplication(db: Database, id: string): Promise<string | null> {
  const row = await db.prepare('SELECT resume_key FROM applications WHERE id = ?').bind(id).first<{ resume_key: string | null }>();
  await db.batch([
    db.prepare('DELETE FROM application_notes WHERE application_id = ?').bind(id),
    db.prepare('DELETE FROM applications WHERE id = ?').bind(id),
  ]);
  return row?.resume_key ?? null;
}
