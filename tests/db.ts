import { Miniflare } from 'miniflare';
import { migrate } from '../src/lib/server/migrate';

/** A real, empty D1 database and file store with every migration applied. */
export async function testEnv() {
  const mf = new Miniflare({
    workers: [{
      config: {
        name: 'tests',
        compatibilityDate: '2026-12-01',
        env: { DB: { type: 'd1', name: 'tests' }, FILES: { type: 'kv' } },
        manifest: {
          mainModule: 'index.mjs',
          modulesRoot: '/',
          modules: { 'index.mjs': { type: 'esm', contents: 'export default { fetch: () => new Response() }' } },
        },
      },
    }],
  });
  const DB = (await mf.getD1Database('DB')) as unknown as D1Database;
  const FILES = (await mf.getKVNamespace('FILES')) as unknown as KVNamespace;
  await migrate(DB);
  return { DB, FILES, close: () => mf.dispose() };
}
