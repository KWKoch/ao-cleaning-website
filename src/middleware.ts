import { defineMiddleware } from 'astro:middleware';

const SIGN_IN = '/admin/sign-in';

// Runs before every page and route that is not prebuilt. It prepares the
// database, and lets only the signed-in owner reach anything under /admin.
export const onRequest = defineMiddleware(async (context, next) => {
  if (context.isPrerendered) return next();
  const { env } = await import('cloudflare:workers');
  const { databaseReady } = await import('./lib/server/migrate');
  await databaseReady(env.DB);

  const path = context.routePattern;
  if (path !== '/admin' && !path.startsWith('/admin/')) return next();

  if (path !== SIGN_IN) {
    const { isSignedIn, SESSION_COOKIE } = await import('./lib/server/auth');
    const token = context.cookies.get(SESSION_COOKIE)?.value;
    if (!(await isSignedIn(env.DB, token, env.OWNER_PASSWORD))) return context.redirect(SIGN_IN, 303);
  }
  const response = await next();
  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('X-Robots-Tag', 'noindex');
  response.headers.set('X-Frame-Options', 'DENY');
  return response;
});
