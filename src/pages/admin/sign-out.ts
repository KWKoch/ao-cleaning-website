import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { SESSION_COOKIE, signOut } from '../../lib/server/auth';

export const prerender = false;

export const POST: APIRoute = async ({ cookies, redirect }) => {
  await signOut(env.DB, cookies.get(SESSION_COOKIE)?.value, env.OWNER_PASSWORD);
  cookies.delete(SESSION_COOKIE, { path: '/admin' });
  return redirect('/admin/sign-in', 303);
};
