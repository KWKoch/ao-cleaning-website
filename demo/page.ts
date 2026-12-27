// Turns the site's pages into demo pages. Used when the demo is built, for the
// ready-made pages, and in the browser, for the pages made on request.
export interface DemoAddress { origin: string; base: string }

const REAL_SITE = 'https://www.aocleaningco.com';

export const demoStyle = (css: string, base: string) => css.replace(/url\((["']?)\/(?!\/)/g, `url($1${base}/`);

/** Addresses written inside scripts. */
export const demoScript = (js: string, base: string) =>
  js.replace(/(["'`])\/(?=(_astro|api|admin|book|booking|careers|estimate)\b)/g, `$1${base}/`);

const starter = (base: string) =>
  `<script>if('serviceWorker' in navigator)navigator.serviceWorker.register('${base}/demo.js').catch(function(){})</script>`;

// Service workers need https, and GitHub can forward visitors to plain http.
const secure = `<script>if(location.protocol==='http:'&&location.hostname!=='localhost')location.replace(location.href.replace('http:','https:'))</script>`;

// Forms work only through the demo's code in the browser. Without it (some
// private windows block it), hold them back so nothing goes to the host.
const holdForms = `<script>document.addEventListener('submit',function(e){
var w=navigator.serviceWorker;if(w&&w.controller)return;
e.preventDefault();e.stopImmediatePropagation();
var form=e.target,button=e.submitter,over=false;
var stop=function(){if(over)return;over=true;var p=form.querySelector('.not-sent')||form.appendChild(document.createElement('p'));p.className='not-sent';p.setAttribute('role','alert');p.textContent='This form can’t be sent from a private window. Please open the page in a normal window, or call us.'};
if(!w)return stop();
w.addEventListener('controllerchange',function(){if(!over){over=true;form.requestSubmit(button)}},{once:true});
setTimeout(stop,8000)},true)</script>`;

export function demoPage(html: string, { origin, base }: DemoAddress): string {
  const page = html
    .replace(/<script type="application\/ld\+json">.*?<\/script>/gs, '')
    .replace(/<link rel="canonical"[^>]*>|<meta (name="robots"|property="og:url")[^>]*>/g, '')
    .replace(/(\s(?:href|src|action|formaction)=")\/(?!\/)/g, `$1${base}/`)
    .replace(/(\ssrcset=")([^"]*)/g, (_, start, list) => start + list.replace(/(^|,\s*)\/(?!\/)/g, `$1${base}/`))
    .replaceAll(`content="${REAL_SITE}/`, `content="${origin}${base}/`)
    .replace('<head>', '<head><meta name="robots" content="noindex, nofollow">' + secure + holdForms);
  return demoScript(demoStyle(page, base), base)
    .replace('</body>', `${starter(base)}</body>`);
}

/**
 * Shown when the server has no page at an address. The first visit to a page
 * made on request lands here: start the demo's code, then open the page again.
 */
export const starting = (base: string) => `<section style="padding:12vh var(--gutter) 24vh;text-align:center">
<h1 id="page-title">We can’t find that page</h1><p id="page-text">Try <a href="${base}/services">our services</a>, or <a href="${base}/contact">contact us</a>.</p></section>
<script>
// Inside the estimate panel, show only the message.
if (window.top !== window) document.head.insertAdjacentHTML('beforeend', '<style>body > :not(main){display:none!important}</style>');
if (/^\\/(book|booking|estimate|admin|api|demo-reset)(\\/|$)/.test(location.pathname.slice(${base.length}))) {
  var say = function (title, text) {
    document.getElementById('page-title').textContent = title;
    document.getElementById('page-text').textContent = text;
  };
  var blocked = function () {
    say('This page can’t open here', 'Please open it in a normal (not private) window of Chrome, Edge, Safari or Firefox.');
  };
  // One reload is enough; more would mean the browser keeps bypassing the code.
  var tried = sessionStorage.getItem('demo-tried') === location.href;
  if (tried || !('serviceWorker' in navigator)) {
    sessionStorage.removeItem('demo-tried');
    blocked();
  } else {
    document.title = 'AO Cleaning Company';
    say('One moment…', '');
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
