// The parts of Cloudflare's database and file store that the site uses, on top
// of SQLite running in the browser. Everything lives in one SQLite file.
import type { Database, SqlValue } from 'sql.js';

export function openDatabase(raw: Database, changed: () => void = () => {}) {
  const run = (sql: string, values: SqlValue[]) => {
    const statement = raw.prepare(sql);
    try {
      statement.bind(values);
      const results: Record<string, SqlValue>[] = [];
      while (statement.step()) results.push(statement.getAsObject());
      const reads = /^\s*(--.*\n\s*)*SELECT\b/i.test(sql);
      if (!reads) changed();
      return { success: true, results, meta: { changes: reads ? 0 : raw.getRowsModified() } };
    } finally {
      statement.free();
    }
  };
  const prepare = (sql: string, values: SqlValue[] = []) => ({
    bind: (...v: SqlValue[]) => prepare(sql, v),
    run: async () => run(sql, values),
    all: async () => run(sql, values),
    first: async (column?: string) => {
      const row = run(sql, values).results[0];
      return row ? (column ? row[column] : row) : null;
    },
    now: () => run(sql, values),
  });
  const batch = async (statements: ReturnType<typeof prepare>[]) => {
    raw.run('BEGIN');
    try {
      const results = statements.map((s) => s.now());
      raw.run('COMMIT');
      return results;
    } catch (e) {
      raw.run('ROLLBACK');
      throw e;
    }
  };
  return { raw, d1: { prepare, batch } as unknown as D1Database };
}

export function fileStore(raw: () => Database, changed: () => void = () => {}) {
  const table = () => raw().run('CREATE TABLE IF NOT EXISTS demo_files (key TEXT PRIMARY KEY, data BLOB, metadata TEXT)');
  return {
    async put(key: string, data: ArrayBuffer, { metadata }: { metadata: unknown }) {
      table();
      raw().run('INSERT OR REPLACE INTO demo_files VALUES (?, ?, ?)', [key, new Uint8Array(data), JSON.stringify(metadata)]);
      changed();
    },
    async getWithMetadata(key: string) {
      table();
      const row = raw().exec('SELECT data, metadata FROM demo_files WHERE key = ?', [key])[0]?.values[0];
      return row
        ? { value: (row[0] as Uint8Array).slice().buffer, metadata: JSON.parse(row[1] as string) }
        : { value: null, metadata: null };
    },
    async delete(key: string) {
      table();
      raw().run('DELETE FROM demo_files WHERE key = ?', [key]);
      changed();
    },
  } as unknown as KVNamespace;
}
