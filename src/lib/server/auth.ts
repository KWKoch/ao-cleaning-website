import { randomToken, sameText, sha256 } from './crypto';

// Owner sign-in. src/middleware.ts calls isSignedIn for everything under
// /admin, so pages and routes there need no check of their own.
export const SESSION_COOKIE = 'ao_owner';
export const SESSION_SECONDS = 60 * 60 * 24 * 30;

const now = () => Math.floor(Date.now() / 1000);

/** Returns a new session token, or null when the password is wrong or not set up. */
export async function signIn(db: D1Database, password: string, ownerPassword?: string): Promise<string | null> {
  if (!ownerPassword || !(await sameText(password, ownerPassword))) return null;
  const token = randomToken(32);
  await db
    .prepare('INSERT INTO owner_sessions (token_hash, expires_at) VALUES (?, ?)')
    // Mixing the password in signs everyone out when the password changes.
    .bind(await sha256(`${token}.${ownerPassword}`), now() + SESSION_SECONDS)
    .run();
  return token;
}

export async function isSignedIn(db: D1Database, token?: string, ownerPassword?: string): Promise<boolean> {
  if (!token || !ownerPassword) return false;
  const row = await db
    .prepare('SELECT 1 FROM owner_sessions WHERE token_hash = ? AND expires_at > ?')
    .bind(await sha256(`${token}.${ownerPassword}`), now())
    .first();
  return row !== null;
}

export async function signOut(db: D1Database, token?: string, ownerPassword?: string): Promise<void> {
  if (!token || !ownerPassword) return;
  await db.prepare('DELETE FROM owner_sessions WHERE token_hash = ?').bind(await sha256(`${token}.${ownerPassword}`)).run();
}
