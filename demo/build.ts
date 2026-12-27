// Builds the concept demo for a host that only serves files, like GitHub
// Pages. Run by `npm run demo`, after the normal build.
//   npm run demo -- https://example.github.io/some-repo
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { rolldown } from 'rolldown';
import sharp from 'sharp';
import { SAMPLE_PHOTOS } from './photos.ts';
import { demoPage, demoScript, demoStyle, starting } from './page.ts';

const { origin, pathname } = new URL(process.argv[2] ?? 'https://kwkoch.github.io/ao-cleaning-website');
const base = pathname.replace(/\/$/, '');
const built = '.cloudflare/output/v1/workers/default';
const out = 'demo-dist';

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
cpSync(join(built, 'assets'), out, { recursive: true });
// Only for the full site. A sitemap would invite search engines in.
for (const name of readdirSync(out)) if (/^(_headers|_redirects|robots\.txt|sitemap.*)$/.test(name)) rmSync(join(out, name));

for (const name of readdirSync(out, { recursive: true, encoding: 'utf8' })) {
  const file = join(out, name);
  const change = (edit: (text: string) => string) => writeFileSync(file, edit(readFileSync(file, 'utf8')));
  if (name.endsWith('.css')) change((css) => demoStyle(css, base));
  if (name.endsWith('.js')) change((js) => demoScript(js, base));
  if (!name.endsWith('.html')) continue;
  if (name === '404.html') change((html) => html.replace(/<main>.*<\/main>/s, () => `<main>${starting(base)}</main>`));
  change((html) => demoPage(html, { origin, base }));
  // /services is both a page and a folder. Hosts differ in which one they open.
  const folder = file.slice(0, -'.html'.length);
  if (existsSync(folder)) cpSync(file, join(folder, 'index.html'));
}

const bundle = await rolldown({
  input: 'demo/worker.ts',
  platform: 'browser',
  resolve: { alias: { 'site-server': resolve(built, 'bundle/entry.mjs'), 'cloudflare:workers': resolve('demo/workers.ts') } },
  transform: { define: { BUILD: JSON.stringify(String(Date.now())) } },
});
await bundle.write({ file: join(out, 'demo.js'), format: 'iife', minify: true, codeSplitting: false });
mkdirSync(join(out, 'sample'));
for (const name of SAMPLE_PHOTOS) {
  const source = ['.webp', '.jpg'].map((type) => join('src/assets', name.replace('.jpg', type))).find(existsSync)!;
  await sharp(source).resize({ width: 1000, withoutEnlargement: true }).jpeg({ quality: 75 }).toFile(join(out, 'sample', name));
}
cpSync('node_modules/sql.js/dist/sql-wasm-browser.wasm', join(out, 'sqlite.wasm'));
writeFileSync(join(out, '.nojekyll'), ''); // or GitHub drops the _astro folder
console.log(`Demo for ${origin}${base}/ is in ${out}/`);
