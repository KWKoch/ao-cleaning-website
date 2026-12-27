import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { isEmail } from '../../lib/booking/request';
import { sendEmail } from '../../lib/server/email';
import { isTrapped, underLimit } from '../../lib/server/limits';

export const prerender = false;

export const POST: APIRoute = async ({ request, url, clientAddress, redirect }) => {
  const form = await request.formData();
  const get = (name: string, max = 200) => String(form.get(name) ?? '').trim().slice(0, max);
  // The page's script asks for JSON. Without the script the browser needs a page.
  const wantsJson = request.headers.get('Accept')?.includes('application/json');
  const done = () => (wantsJson ? Response.json({ ok: true }) : redirect('/thanks', 303));
  const fail = (error: string, status: number) => (wantsJson ? Response.json({ error }, { status }) : new Response(error, { status }));

  if (isTrapped(form)) return done();
  const name = `${get('first')} ${get('last')}`.trim();
  const email = get('email');
  const phone = get('phone');
  const body = get('message', 5000);
  const interests = form.getAll('interest').map(String).join(', ').slice(0, 200);
  if (!name || !isEmail(email) || !body) return fail('Please fill in your name, a working email address and a message.', 422);
  if (!(await underLimit(env.DB, 'contact', clientAddress, 5, 60))) return fail('That’s a lot of messages in one hour. Please call us instead.', 429);

  await env.DB
    .prepare('INSERT INTO messages (name, email, phone, interests, body) VALUES (?, ?, ?, ?, ?)')
    .bind(name, email, phone, interests, body)
    .run();
  await sendEmail(env, {
    to: env.OWNER_EMAIL, replyTo: email, subject: `Website message from ${name}`,
    text: [`${name}\n${email}${phone && `\n${phone}`}`, interests && `Interested in: ${interests}`, body, `All messages: ${url.origin}/admin/messages`].filter(Boolean).join('\n\n'),
  });
  return done();
};
