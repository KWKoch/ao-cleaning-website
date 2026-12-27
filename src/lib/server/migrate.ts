// The site brings its own database up to date, so deploying needs no extra
// step. Migrations are the files in /migrations, applied once, in name order.
// Statements are split on a semicolon at the end of a line, so don't use
// triggers or put one at the end of a comment line.
const files = import.meta.glob<string>('/migrations/*.sql', { query: '?raw', import: 'default', eager: true });

export async function migrate(db: D1Database): Promise<void> {
  await db.prepare('CREATE TABLE IF NOT EXISTS site_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)').run();
  const applied = async () =>
    new Set((await db.prepare('SELECT name FROM site_migrations').all<{ name: string }>()).results.map((r) => r.name));
  let done = await applied();
  for (const path of Object.keys(files).sort()) {
    const name = path.split('/').pop()!;
    if (done.has(name)) continue;
    const statements = files[path].split(/;\s*$/m).map((s) => s.trim()).filter((s) => s.replace(/^--.*$/gm, '').trim());
    try {
      // One transaction. Recording the name first makes a second copy of the
      // site that starts at the same moment fail here and change nothing.
      await db.batch([
        db.prepare('INSERT INTO site_migrations (name) VALUES (?)').bind(name),
        ...statements.map((s) => db.prepare(s)),
      ]);
    } catch (e) {
      done = await applied();
      if (!done.has(name)) throw e;
    }
  }
}

let ready: Promise<void> | undefined;
/** Runs once for each running copy of the site; tries again after a failure. */
export function databaseReady(db: D1Database): Promise<void> {
  ready ??= migrate(db).catch((e) => {
    ready = undefined;
    throw e;
  });
  return ready;
}
