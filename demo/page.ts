// Turns the site's pages into demo pages. Used when the demo is built, for the
// ready-made pages, and in the browser, for the pages made on request.
export interface DemoAddress { origin: string; base: string }

const REAL_SITE = 'https://www.aocleaningco.com';

export const demoStyle = (css: string, base: string) => css.replace(/url\((["']?)\/(?!\/)/g, `url($1${base}/`);

/** Addresses written inside scripts. */
export const demoScript = (js: string, base: string) =>
  js.replace(/(["'`])\/(?=(_astro|api|admin|book|booking|careers)\b)/g, `$1${base}/`);

const banner = (base: string) => `<style>
.demo-bar{position:relative;z-index:1;padding:10px var(--gutter);background:#000;color:#fff;font-size:.9rem;line-height:1.4}
.demo-bar a{color:#fff;margin-right:16px;white-space:nowrap}
</style><aside class="demo-bar" aria-label="About this demo"><strong>Concept demo.</strong> This isn’t AO Cleaning Company’s real website. Nothing you enter is sent to anyone; it stays in this browser. <a href="${base}/admin">See the owner’s side</a><a href="${base}/demo-reset">Start over</a></aside>`;

const starter = (base: string) =>
  `<script>if('serviceWorker' in navigator)navigator.serviceWorker.register('${base}/demo.js').catch(function(){})</script>`;

export function demoPage(html: string, { origin, base }: DemoAddress): string {
  const page = html
    .replace(/<script type="application\/ld\+json">.*?<\/script>/gs, '')
    .replace(/<link rel="canonical"[^>]*>|<meta (name="robots"|property="og:url")[^>]*>/g, '')
    .replace(/(\s(?:href|src|action|formaction)=")\/(?!\/)/g, `$1${base}/`)
    .replace(/(\ssrcset=")([^"]*)/g, (_, start, list) => start + list.replace(/(^|,\s*)\/(?!\/)/g, `$1${base}/`))
    .replaceAll(`content="${REAL_SITE}/`, `content="${origin}${base}/`)
    .replace('<title>', '<title>Concept demo: ')
    .replace('<head>', '<head><meta name="robots" content="noindex, nofollow">');
  return demoScript(demoStyle(page, base), base)
    .replace(/<body[^>]*>/, (body) => body + banner(base))
    .replace('</body>', `${starter(base)}</body>`);
}

/**
 * Shown when the server has no page at an address. The first visit to a page
 * made on request lands here: start the demo's code, then open the page again.
 */
export const starting = (base: string) => `<section style="padding:12vh var(--gutter) 24vh;text-align:center">
<h1 id="demo-title">Page not found</h1><p id="demo-text">Try <a href="${base}/">the home page</a>.</p></section>
<script>
if (/^\\/(book|booking|admin|api|demo-reset)(\\/|$)/.test(location.pathname.slice(${base.length}))) {
  var say = function (title, text) {
    document.getElementById('demo-title').textContent = title;
    document.getElementById('demo-text').textContent = text;
  };
  var blocked = function () {
    say('This part of the demo can’t run here', 'This browser is blocking it. Open the link in a normal (not private) window of Chrome, Edge, Safari or Firefox.');
  };
  // One reload is enough; more would mean the browser keeps bypassing the code.
  var tried = sessionStorage.getItem('demo-tried') === location.href;
  if (tried || !('serviceWorker' in navigator)) {
    sessionStorage.removeItem('demo-tried');
    blocked();
  } else {
    say('Starting the demo…', 'This takes a few seconds the first time.');
    setTimeout(blocked, 20000);
    navigator.serviceWorker.register('${base}/demo.js').then(function () {
      return navigator.serviceWorker.ready;
    }).then(function () {
      sessionStorage.setItem('demo-tried', location.href);
      location.reload();
    }).catch(blocked);
  }
}
</script>`;
