// The demo's service worker. It runs the site's real server code inside the
// visitor's browser: pages made on request, the forms and the owner's area.
import initSqlJs from 'sql.js/dist/sql-wasm-browser.js';
import server from 'site-server';
import { SESSION_COOKIE, signIn } from '../src/lib/server/auth';
import { demoPage } from './page';
import { addSamples, toForm } from './sample';
import { SAMPLE_PHOTOS } from './photos';
import { env, state, useDatabase } from './workers';

declare const BUILD: string;
const worker = self as any;
const { origin, pathname } = new URL(worker.registration.scope);
const base = pathname.replace(/\/$/, '');
const onRequest = /^\/(book|booking|estimate|admin|api|demo-reset)(\/|$)/;

// Saved in this browser only, so the demo survives the browser stopping it.
const store = <T>(use: (s: IDBObjectStore) => IDBRequest): Promise<T> => new Promise((resolve, reject) => {
  const opening = indexedDB.open('ao-concept-demo', 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore('saved');
  opening.onerror = () => reject(opening.error);
  opening.onsuccess = () => {
    const done = opening.result.transaction('saved', 'readwrite');
    const asked = use(done.objectStore('saved'));
    done.oncomplete = () => { opening.result.close(); resolve(asked.result); };
    done.onerror = done.onabort = () => { opening.result.close(); reject(done.error); };
  };
});

let database: undefined | { export(): Uint8Array };
let session = '';
const save = async () => {
  if (!state.changed) return;
  state.changed = false;
  await store((s) => s.put({ build: BUILD, data: database!.export() }, 'site'));
};

interface Call { method?: string; headers?: HeadersInit; body?: BodyInit | null }
async function ask(path: string, { method = 'GET', headers, body }: Call = {}): Promise<Response> {
  const request = new Request(origin + path, { method, headers, body });
  // Browsers don't let a Request carry these, but the server code reads them.
  const all = new Headers(request.headers);
  all.set('cookie', `${SESSION_COOKIE}=${session}`);
  all.set('origin', origin);
  all.set('cf-connecting-ip', '192.0.2.1');
  Object.defineProperty(request, 'headers', { value: all });
  return server.fetch(request, env, { waitUntil() {}, passThroughOnException() {} });
}

/** Empties every table and puts the made-up customers back. */
async function startOver() {
  const tables = (await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name <> 'site_migrations'").all<{ name: string }>()).results;
  await env.DB.batch(tables.map((t) => env.DB.prepare(`DELETE FROM ${t.name}`)));
  session = (await signIn(env.DB, env.OWNER_PASSWORD, env.OWNER_PASSWORD))!;
  await addSamples(
    (path, values) => ask(path, values && { method: 'POST', body: toForm(values) }),
    async () => (await env.DB.prepare('SELECT id FROM applications ORDER BY rowid').all<{ id: string }>()).results.map((r) => r.id),
    await Promise.all(SAMPLE_PHOTOS.map(async (name) => new File([await (await fetch(`${base}/sample/${name}`)).blob()], name, { type: 'image/jpeg' }))),
  );
}

async function start() {
  const saved = await store<{ build: string; data: Uint8Array } | undefined>((s) => s.get('site'));
  const mine = saved?.build === BUILD ? saved.data : undefined;
  // The server code prepares its tables once per run, so open only one database.
  if (!database) {
    const SQL = await initSqlJs({ locateFile: () => `${base}/sqlite.wasm` });
    const opened = new SQL.Database(mine);
    useDatabase(opened);
    database = opened;
  }
  await ask('/book'); // the first page prepares the tables
  if (mine) session = (await signIn(env.DB, env.OWNER_PASSWORD, env.OWNER_PASSWORD))!;
  else await startOver();
  await save();
}

let ready: Promise<void> | undefined;
let queue: Promise<unknown> = Promise.resolve();

async function answer(request: Request, path: string, body: ArrayBuffer | null): Promise<Response> {
  const to = (place: string) => new Response(null, { status: 303, headers: { Location: `${origin}${base}${place}` } });
  // The site's addresses have no slash at the end, but people type one.
  const [page, search = ''] = path.split(/(?=\?)/);
  if (page.endsWith('/')) return to(page.replace(/\/+$/, '') + search);
  await (ready ??= start().catch((e) => { ready = undefined; throw e; }));
  if (path === '/demo-reset') {
    await startOver();
    await save();
    return to('/');
  }
  // Each visitor is the owner of their own copy, so there is nothing to sign in to.
  if (path === '/admin/sign-in') return to('/admin');
  if (path === '/admin/sign-out') return to('/');

  const { method, headers } = request;
  const response = await ask(path, { method, headers, body });
  await save();

  const out = new Headers(response.headers);
  const { status } = response;
  const place = out.get('Location');
  if (place) {
    const next = new URL(place, origin);
    return to(next.pathname + next.search);
  }
  const type = out.get('Content-Type') ?? '';
  if (type.includes('text/html')) return new Response(demoPage(await response.text(), { origin, base }), { status, headers: out });
  if (path === '/api/book' || path === '/api/estimate') {
    const result = await response.json() as { url?: string };
    if (result.url) result.url = base + result.url;
    return Response.json(result, { status });
  }
  return new Response(response.body, { status, headers: out });
}

worker.addEventListener('install', () => worker.skipWaiting());
worker.addEventListener('activate', (event: any) => event.waitUntil(worker.clients.claim()));
worker.addEventListener('fetch', (event: any) => {
  const request: Request = event.request;
  const url = new URL(request.url);
  if (url.origin !== origin || !url.pathname.startsWith(`${base}/`)) return;
  const path = url.pathname.slice(base.length);
  if (!onRequest.test(path)) {
    // The host lets browsers keep pages for a while. Ask it for the newest one.
    if (request.mode === 'navigate') event.respondWith(fetch(new Request(request, { cache: 'no-cache' })).catch(() => fetch(request)));
    return;
  }
  const body = request.method === 'GET' || request.method === 'HEAD' ? null : request.arrayBuffer();
  // One at a time, so each change is saved before the next one starts.
  const result = queue.then(async () => answer(request, path + url.search, await body));
  queue = result.catch(() => {});
  event.respondWith(result.catch((e) => {
    console.error(e);
    return new Response('Something went wrong. Please go back and try again.', { status: 500, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }));
});
