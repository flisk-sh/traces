// A tab that was opened as one account must not show or change anything after a switch to another (flisk-sh/connectors ADR 0133, rule 3).
// The page sends the GitHub id it was drawn for; another id is refused. A page without an id is from before this check, and a script with a
// key has no session.
import { auth, siteOf } from './session.js';

export async function isOldTab(request, env) {
  const as = request.headers.get('x-flisk-account');
  const user = as ? await auth.read(request, siteOf(env, request)) : null;
  return Boolean(user) && String(user.id) !== as;
}
