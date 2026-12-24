// Lets one GitHub Actions job read the error groups with the token GitHub gives it, so there is no key to make or paste.
// Every rule here is decided in flisk-sh/connectors ADR 0150. The allowed jobs are public ids in wrangler.toml (READERS).
export const ISSUER = 'https://token.actions.githubusercontent.com';
const JWKS_URL = `${ISSUER}/.well-known/jwks`;
const MAX_TOKEN = 4096;
const SLACK = 60; // seconds two clocks may differ
const MAX_AGE = 600; // our own limit on `iat`; GitHub documents no lifetime
const FRESH = 3600_000; // a key list is used for an hour
const STALE = 24 * 3600_000; // and kept for a day when GitHub cannot be reached
const RETRY = 60_000; // GitHub is asked at most once a minute, whatever tokens arrive

let cache = { keys: null, at: 0, tried: -Infinity };
export const resetKeys = () => { cache = { keys: null, at: 0, tried: -Infinity }; };

const bytes = (part) => {
  if (!/^[A-Za-z0-9_-]+$/.test(part)) throw new Error('not base64url');
  return Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
};
const parse = (part) => {
  const value = JSON.parse(new TextDecoder().decode(bytes(part)));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('not an object');
  return value;
};

async function refresh(now, fetcher) {
  cache.tried = now; // set before the call, so requests that arrive together do not all ask
  try {
    const res = await fetcher(JWKS_URL, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return;
    const { keys } = await res.json();
    if (Array.isArray(keys) && keys.length) cache = { keys, at: now, tried: now };
  } catch { /* the old list stays, until it is a day old */ }
}

async function keyFor(kid, now, fetcher) {
  const find = () => (cache.keys && now - cache.at < STALE ? cache.keys.find((k) => k.kid === kid && k.kty === 'RSA') : undefined);
  const known = find();
  if (known && now - cache.at < FRESH) return known;
  if (now - cache.tried >= RETRY) await refresh(now, fetcher);
  return find();
}

function readers(env) {
  try { const list = JSON.parse(env.READERS || '[]'); return Array.isArray(list) ? list : []; } catch { return []; }
}

const EXACT = ['aud', 'repository', 'repository_id', 'repository_owner_id', 'ref', 'workflow_ref'];
// A reader entry with a missing field matches nothing: an unfinished entry must not open the door.
const mismatch = (reader, claims) => EXACT.find((name) => typeof reader[name] !== 'string' || !reader[name] || claims[name] !== reader[name]);

/** Why the token is refused, or null when this job may make this request. */
async function refusal(token, request, env, { now, fetcher }) {
  const [head, body, signature] = token.split('.');
  let header; let claims; let sig;
  try { header = parse(head); claims = parse(body); sig = bytes(signature); } catch { return 'not a token'; }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) return 'alg or kid';
  // Only to refuse early, so that a made-up token never makes Traces call GitHub. Nothing is accepted before the signature is checked.
  if (claims.iss !== ISSUER) return 'iss';
  const path = new URL(request.url).pathname;
  const list = readers(env);
  const reader = list.find((r) => !mismatch(r, claims) && Array.isArray(r.paths) && r.paths.includes(path));
  if (!reader) return `no reader (${list.length === 1 ? mismatch(list[0], claims) ?? 'path' : 'claims or path'})`;

  const jwk = await keyFor(header.kid, now, fetcher);
  if (!jwk) return 'unknown key';
  let valid = false;
  try {
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, new TextEncoder().encode(`${head}.${body}`));
  } catch { /* refused below */ }
  if (!valid) return 'signature';

  // The claims are GitHub's from here on: the signature covers the exact text that was read above.
  const seconds = now / 1000;
  if (!Number.isFinite(claims.exp) || claims.exp + SLACK < seconds) return 'exp';
  if (!Number.isFinite(claims.nbf) || claims.nbf - SLACK > seconds) return 'nbf';
  if (!Number.isFinite(claims.iat) || claims.iat - SLACK > seconds || claims.iat + MAX_AGE < seconds) return 'iat';
  if (claims.ref_type !== 'branch') return 'ref_type';
  if (!['schedule', 'workflow_dispatch'].includes(claims.event_name)) return 'event_name';
  if (claims.runner_environment !== 'github-hosted') return 'runner_environment';
  return null;
}

/** True only for a GET by a job listed in READERS, on a path that job may read. Anything else keeps the ordinary rules. */
export async function jobMayRead(request, env, { now = Date.now(), fetcher = fetch, log = console.log } = {}) {
  if (request.method !== 'GET') return false;
  const token = /^Bearer (\S+)$/.exec(request.headers.get('authorization') || '')?.[1];
  if (!token || token.length > MAX_TOKEN || token.split('.').length !== 3) return false;
  const why = await refusal(token, request, env, { now, fetcher });
  if (why) log(`job token refused: ${why}`); // the name of the check only, never the token or a claim's value
  return !why;
}
