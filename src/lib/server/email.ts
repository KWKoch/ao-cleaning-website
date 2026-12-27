export interface EmailEnv {
  DB: D1Database;
  EMAIL_FROM: string;
  RESEND_API_KEY?: string;
}
export interface Email {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
}
export type EmailStatus = 'sent' | 'failed' | 'off';

/**
 * Sends one plain-text email and logs it in the `emails` table. It never
 * throws, so a mail problem can't lose a booking or an application. Without
 * RESEND_API_KEY the email is only logged, with status "off".
 */
export async function sendEmail(env: EmailEnv, email: Email): Promise<EmailStatus> {
  // Line breaks in a header could add extra headers.
  const subject = email.subject.replace(/[\r\n]+/g, ' ').slice(0, 200);
  let status: EmailStatus = 'off';
  let error: string | null = null;
  if (env.RESEND_API_KEY) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env.EMAIL_FROM, to: [email.to], subject, text: email.text, reply_to: email.replyTo }),
        signal: AbortSignal.timeout(10_000),
      });
      status = res.ok ? 'sent' : 'failed';
      if (!res.ok) error = `${res.status} ${(await res.text()).slice(0, 500)}`;
    } catch (e) {
      status = 'failed';
      error = String(e).slice(0, 500);
    }
  }
  if (error) console.error('Email failed:', error);
  try {
    await env.DB
      .prepare('INSERT INTO emails (to_address, reply_to, subject, body, status, error) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(email.to, email.replyTo ?? null, subject, email.text, status, error)
      .run();
  } catch (e) {
    console.error('Email log failed:', e);
  }
  return status;
}
