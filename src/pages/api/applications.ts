import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { MAX_RESUME_BYTES } from '../../lib/hiring/application';
import { submitApplication } from '../../lib/hiring/submit';

export const prerender = false;

export const POST: APIRoute = async ({ request, clientAddress, redirect }) => {
  if (Number(request.headers.get('content-length')) > MAX_RESUME_BYTES + 100_000)
    return Response.json({ errors: { resume: 'Please choose a file under 5 MB.' } }, { status: 413 });
  const { status, errors } = await submitApplication(env, await request.formData(), clientAddress);
  if (request.headers.get('accept') === 'application/json') return Response.json({ errors }, { status });
  // Without JavaScript the browser shows this answer itself.
  if (status === 200) return redirect('/careers/thanks', 303);
  const problems = errors ? Object.values(errors) : ['Too many tries. Please wait an hour, then try again.'];
  return new Response(`Your application was not sent. Go back to fix this:\n\n${problems.join('\n')}`, { status });
};
