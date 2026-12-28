import assert from 'node:assert/strict';
import initSqlJs from 'sql.js';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { fileStore, openDatabase } from '../demo/database';
import { demoPage, demoScript, demoStyle } from '../demo/page';
import { estimate } from '../src/lib/booking/pricing';
import { findService } from '../src/lib/booking/services';
import { defaultSettings as s } from '../src/lib/booking/settings';
import { confirm, createBooking, visits } from '../src/lib/booking/store';
import { migrate } from '../src/lib/server/migrate';

const at = { origin: 'https://demo.example', base: '/concept' };
const page = (head: string, body = '') => demoPage(`<!DOCTYPE html><html><head><title>Book</title>${head}</head><body>${body}</body></html>`, at);

test('links, pictures and scripts move under the demo address', () => {
  const html = page('<link rel="stylesheet" href="/_astro/a.css">', '<a href="/">Home</a><a href="/book">Book</a><a href="#main">x</a><a href="https://x.example/book">y</a>'
    + '<img src="/_astro/a.webp" srcset="/_astro/a.webp 640w, /_astro/b.webp 960w"><form action="/api/applications"></form><script type="module">import"/_astro/c.js"</script>');
  for (const part of ['href="/concept/_astro/a.css"', 'href="/concept/"', 'href="/concept/book"', 'href="#main"', 'href="https://x.example/book"',
    'src="/concept/_astro/a.webp"', 'srcset="/concept/_astro/a.webp 640w, /concept/_astro/b.webp 960w"', 'action="/concept/api/applications"', 'import"/concept/_astro/c.js"'])
    expect(html).toContain(part);
  assert.equal(demoStyle('src:url(/_astro/f.woff2)', '/concept'), 'src:url(/concept/_astro/f.woff2)');
  assert.equal(demoScript('location.href=`/careers/thanks`;fetch("/api/book")', '/concept'), 'location.href=`/concept/careers/thanks`;fetch("/concept/api/book")');
  assert.equal(demoScript('go("/estimate/a")', '/concept'), 'go("/concept/estimate/a")');
});

test('every page looks like the finished site, stays out of search and never points at the live one', () => {
  const html = page('<meta name="robots" content="noindex"><link rel="canonical" href="https://www.aocleaningco.com/book"><meta property="og:url" content="https://www.aocleaningco.com/book">'
    + '<meta property="og:image" content="https://www.aocleaningco.com/_astro/a.jpg"><script type="application/ld+json">{"@type":"LocalBusiness"}</script>');
  assert.equal(html.match(/name="robots"/g)!.length, 1);
  expect(html).toContain('content="noindex, nofollow"');
  expect(html).toContain('<title>Book</title>');
  expect(html).not.toMatch(/concept demo|sample|start over/i);
  expect(html).toContain('content="https://demo.example/concept/_astro/a.jpg"');
  expect(html).not.toContain('www.aocleaningco.com');
  expect(html).not.toContain('ld+json');
});

test('a page opened without https moves to https, where booking can run', () => {
  const code = page('').match(/<script>(if\(location\.protocol.*?)<\/script>/)?.[1];
  assert.ok(code);
  const visit = (href: string) => {
    let to = '';
    const { protocol, hostname } = new URL(href);
    new Function('location', code)({ protocol, hostname, href, replace: (next: string) => { to = next; } });
    return to;
  };
  assert.equal(visit('http://site.example/concept/book?a=1#b'), 'https://site.example/concept/book?a=1#b');
  assert.equal(visit('https://site.example/concept/book'), '');
  assert.equal(visit('http://localhost:4000/concept/book'), '');
});

test('a form is held back unless the demo code is there to answer it', () => {
  const code = page('').match(/<script>(document\.addEventListener\('submit'[\s\S]*?)<\/script>/)?.[1];
  assert.ok(code);
  const held = (serviceWorker: unknown) => {
    let handler = (_: unknown) => {};
    let stopped = false;
    const note = { setAttribute() {}, className: '', textContent: '' };
    const document = { addEventListener: (_: string, h: typeof handler) => { handler = h; }, createElement: () => note };
    new Function('document', 'navigator', 'setTimeout', code)(document, { serviceWorker }, () => {});
    handler({ preventDefault() { stopped = true; }, stopImmediatePropagation() {}, target: { querySelector: () => null, appendChild: () => note } });
    return stopped;
  };
  assert.equal(held({ controller: {} }), false);
  assert.equal(held({ controller: null, addEventListener() {} }), true);
  assert.equal(held(undefined), true);
});

let SQL: Awaited<ReturnType<typeof initSqlJs>>;
let db: ReturnType<typeof openDatabase>;
beforeEach(async () => {
  SQL ??= await initSqlJs();
  db = openDatabase(new SQL.Database());
  await migrate(db.d1);
});
afterEach(() => db.raw.close());

const now = { date: '2027-01-04', minutes: 600 };
const job = { service: 'house-cleaning', sqft: 1200, frequency: 'weekly' } as const;
const request = (start: number) => ({
  service: findService('house-cleaning')!, job, estimate: estimate(s, job), quoted: true, answers: [], date: '2027-01-11', start,
  name: 'A', email: 'a@example.com', phone: '5035550100', address: '1 Example St', town: 'Salem', notes: '',
});

test('the browser database runs the real booking code: clashes refused, repeats added', async () => {
  const booked = await createBooking(db.d1, s, request(480), now);
  assert.equal(await createBooking(db.d1, s, request(480), now), null);
  assert.equal(await confirm(db.d1, s, booked!.id, now), true);
  assert.equal(await confirm(db.d1, s, booked!.id, now), false);
  assert.ok((await visits(db.d1, booked!.id)).length > 5);
});

test('a failed batch changes nothing', async () => {
  const add = () => db.d1.prepare("INSERT INTO settings (key, value) VALUES ('a', '1')");
  await assert.rejects(db.d1.batch([add(), add()]));
  assert.equal(await db.d1.prepare('SELECT COUNT(*) AS n FROM settings').first('n'), 0);
});

test('files survive saving and opening the database again', async () => {
  await fileStore(() => db.raw).put('r', new Uint8Array([1, 2, 3]).buffer, { metadata: { name: 'cv.pdf' } });
  const again = new SQL.Database(db.raw.export());
  const files = fileStore(() => again);
  const { value, metadata } = await files.getWithMetadata('r', 'arrayBuffer');
  assert.deepEqual([...new Uint8Array(value as ArrayBuffer)], [1, 2, 3]);
  assert.deepEqual(metadata, { name: 'cv.pdf' });
  await files.delete('r');
  assert.equal((await files.getWithMetadata('r', 'arrayBuffer')).value, null);
});
