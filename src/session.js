// Sign-in for the read page through login.flisk.si (shared file flisk-session.js). Only logins listed in ADMIN_LOGINS may read.
import { fliskSession } from './flisk-session.js';

export const SESSION_DAYS = 7;
export const auth = fliskSession({ slug: 'traces', days: SESSION_DAYS });

// The shared file needs the site's address. A copy that does not set it uses the address of the request.
export const siteOf = (env, request) => (env.PUBLIC_ORIGIN ? env : { ...env, PUBLIC_ORIGIN: new URL(request.url).origin });

export const mayRead = (env, login) => String(env.ADMIN_LOGINS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean).includes(String(login).toLowerCase());

// The login name when the cookie is ours, not expired and the person may read; otherwise null.
export async function readSession(env, request, now = Date.now()) {
  return (await readPerson(env, request, now))?.login ?? null;
}
export async function readPerson(env, request, now = Date.now()) {
  const user = await auth.read(request, siteOf(env, request), now);
  return user && mayRead(env, user.login) ? user : null;
}
