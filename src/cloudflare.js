// Reads the errors that Cloudflare keeps for our Workers and puts them beside the ones that apps send (flisk-sh/connectors ADR 0152).
// Cloudflare sees what an app cannot tell: a Worker that was stopped, and one that sends us nothing. It runs when the groups are read and
// the last look is an hour old, so it needs no timer. It asks for counts of messages, never for requests, addresses or headers.
import { appOf, serviceIsOurs } from './repos.js';

export const EVERY_MS = 3600_000;
const FIRST_LOOK_MS = 24 * 3600_000;
const KEPT_MS = 7 * 24 * 3600_000; // Cloudflare's free plan
const RETRY_MS = 10 * 60_000; // after a failure, so that a page that is opened often does not ask each time
const LAG_MS = 5 * 60_000; // a log line can take minutes to arrive
const MAX_GROUPS = 200;
const FIELDS = ['$metadata.service', '$metadata.trigger', '$metadata.type', '$metadata.error'];

export const ready = (env) => Boolean(env.CF_LOGS_TOKEN && env.CF_ACCOUNT_ID);

const query = (from, to) => ({
  queryId: 'flisk-traces', dry: true, view: 'calculations', limit: MAX_GROUPS, timeframe: { from, to },
  parameters: {
    datasets: ['cloudflare-workers'], filterCombination: 'and',
    filters: [{ key: '$metadata.level', operation: 'eq', type: 'string', value: 'error' }],
    calculations: [{ operator: 'count', alias: 'count' }],
    groupBys: FIELDS.map((value) => ({ type: 'string', value })),
    orderBy: { value: 'count', order: 'desc' }, limit: MAX_GROUPS,
  },
});

/** The question itself. The deploy asks it too, before it trusts a new token (scripts/worker-secrets.mjs). */
export const ask = (env, from, to, fetcher = fetch) => fetcher(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/workers/observability/telemetry/query`, {
  method: 'POST', headers: { authorization: `Bearer ${env.CF_LOGS_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify(query(from, to)), signal: AbortSignal.timeout(12_000),
});

// Paths hold names of people and projects. Only the start of an address that our own code serves is kept; any other is "/page".
const OWN = new Set(['api', 'v1', 'auth', 'mcp', 'service', 'oauth', 'webhook', 'webhooks']);
export function routeOf(trigger) {
  const path = /^[A-Z]+ (\/\S*)$/.exec(String(trigger ?? ''))?.[1];
  if (!path) return '/scheduled'; // a timer or a queue has no address
  const [first = '', second = '', third = ''] = path.split(/[?#]/)[0].split('/').slice(1);
  if (!OWN.has(first)) return first ? '/page' : '/';
  // "/api/v1" is every route of a public API, so an error there said nothing about where it was.
  if (first === 'api' && /^v\d$/.test(second)) return /^[a-z][a-z-]{0,23}$/.test(third) ? `/api/${second}/${third}` : `/api/${second}`;
  return /^[a-z][a-z-]{0,23}$/.test(second) ? `/${first}/${second}` : `/${first}`;
}

// Sign-in and accounts: what kind of error, never its words.
const QUIET = new Set(['login', 'account']);
// The fixed words that login's own code writes first on a line (flisk-sh/login src). They name the kind of error; what follows is dropped.
const LOGIN_KINDS = new Set(['site_not_on_list', 'token_exchange_failed', 'user_not_saved', 'accounts_failed', 'accounts_not_read', 'block_list_bad_entries', 'blocked_user_not_on_block_list']);
export function messageOf(app, text) {
  const lines = String(text ?? '').slice(0, 1000).split('\n').map((l) => l.trim()).filter(Boolean); // cut first: the patterns below take long on a very long line
  const line = lines.find((l) => !/^at /.test(l)) ?? lines[0] ?? ''; // "at worker.js:9:1" says where, not what
  if (QUIET.has(app)) {
    const kind = app === 'login' && /^[a-z_]+/.exec(line)?.[0];
    if (LOGIN_KINDS.has(kind)) return kind;
    return `${/\b([A-Z][A-Za-z]*Error)\b/.exec(line)?.[1] ?? 'an error'} (the text is not kept for ${app})`;
  }
  // What stands in quotes may be what a person typed. A single word in single quotes is kept: it is mostly a name from our code (reading 'name').
  const word = (all, inside) => (/^[\w$.-]{1,40}$/.test(inside) ? all : '<text>');
  return line.replace(/"[^"]*(?:"|$)/g, '<text>').replace(/(?<!\w)'([^']*)'/g, word).replace(/`([^`]*)`/g, word)
    .replace(/\bhttps?:\/\/\S+/g, '<address>').replace(/[^\s@]{1,64}@[^\s@]{1,255}/g, '<email>').slice(0, 200) || 'an error without a text';
}

// { service: 'flisk-chat', ... } from either shape that the API documents: an object, or a list of { key, value }.
const named = (groups) => (Array.isArray(groups) ? Object.fromEntries(groups.map((g) => [g.key, g.value])) : groups ?? {});

const UNTOLD = 'a request failed, and nothing was logged about it';
/** The answer of Cloudflare as rows: { app, route, why, count }. Throws when the answer has another shape, so a change there is noticed. */
export function rowsOf(answer) {
  const found = answer?.result?.calculations?.[0]?.aggregates;
  if (answer?.success !== true || !Array.isArray(found)) throw new Error('Cloudflare answered in a shape that Traces does not know');
  const all = found.map((a) => {
    const [service, trigger, type, error] = FIELDS.map((f) => named(a.groups)[f]);
    return { service, trigger, type, error, count: Number(a.count ?? a.value) };
  }).filter((r) => typeof r.service === 'string' && serviceIsOurs(r.service) && r.count > 0);
  // Each crash is there twice: its message ("cf-worker") and the request that failed ("cf-worker-event"). The request counts only alone.
  const told = new Set(all.filter((r) => r.type !== 'cf-worker-event').map((r) => `${r.service} ${r.trigger}`));
  const rows = new Map();
  for (const r of all) {
    const isRequest = r.type === 'cf-worker-event';
    if (isRequest && told.has(`${r.service} ${r.trigger}`)) continue;
    const app = appOf(r.service);
    const row = { app, route: routeOf(r.trigger), why: isRequest ? UNTOLD : messageOf(app, r.error) };
    const key = JSON.stringify(row);
    rows.set(key, { ...row, count: (rows.get(key)?.count ?? 0) + r.count });
  }
  return [...rows.values()];
}

/** Asks Cloudflare when the last look is an hour old. Returns { state: 'off' | 'fresh' | 'read' | 'failed', added? }; it never throws. */
export async function readCloudflare(env, { scrub, now = Date.now(), fetcher = fetch, log = console.error } = {}) {
  if (!ready(env)) return { state: 'off' };
  const iso = (t) => new Date(t).toISOString();
  const to = now - LAG_MS;
  let before = null;
  try {
    await env.DB.prepare('INSERT INTO trace_sources (name, read_to) VALUES (?, ?) ON CONFLICT(name) DO NOTHING').bind('cloudflare', iso(to - FIRST_LOOK_MS)).run();
    const row = await env.DB.prepare('SELECT read_to, failed FROM trace_sources WHERE name = ?').bind('cloudflare').first();
    if (to - Date.parse(row.read_to) < EVERY_MS) return { state: 'fresh', read_to: row.read_to };
    if (row.failed && now - Date.parse(row.failed) < RETRY_MS) return { state: 'failed', read_to: row.read_to };
    // Two readers at once: only the one that moves the mark asks.
    const moved = await env.DB.prepare('UPDATE trace_sources SET read_to = ? WHERE name = ? AND read_to = ? RETURNING name').bind(iso(to), 'cloudflare', row.read_to).first();
    if (!moved) return { state: 'fresh', read_to: iso(to) };
    before = row.read_to;
    const from = Math.max(Date.parse(before), to - KEPT_MS);
    const res = await ask(env, from, to, fetcher);
    if (!res.ok) throw new Error(`Cloudflare answered ${res.status}`);
    // The time of a row is the start of the look: it was seen after that. A later time could make an error look as if it came back after its fix.
    const seen = iso(from);
    const told = (await env.DB.prepare("SELECT app, route, MIN(why GLOB 'a request failed with [0-9]*') AS bare FROM traces WHERE kind = 'error' AND source IS NULL AND last >= ? GROUP BY app, route").bind(seen).all()).results;
    const known = new Map(told.map((r) => [`${r.app} ${r.route}`, r.bare])); // bare: the app knew the status and nothing else
    // An error that the app has told us itself is left out: its own row says more, unless it is only "a request failed with 500". Only the app cannot tell that it was stopped.
    const rows = rowsOf(await res.json()).map((r) => ({ ...r, why: scrub(r.why) })).filter((r) => {
      const bare = known.get(`${r.app} ${r.route}`);
      return bare === undefined || (bare && r.why !== UNTOLD) || /exceeded (?:CPU|memory)/i.test(r.why);
    });
    // One statement for all rows: D1 allows 50 queries in a request on the free plan, and a look that fails half way must not leave rows that the next one adds again.
    if (rows.length) await env.DB.prepare("INSERT INTO traces (created, app, route, kind, why, n, last, source) SELECT ?1, value ->> 'app', value ->> 'route', 'error', value ->> 'why', value ->> 'count', ?1, 'cloudflare' FROM json_each(?2)").bind(seen, JSON.stringify(rows)).run();
    await env.DB.prepare('UPDATE trace_sources SET failed = NULL WHERE name = ?').bind('cloudflare').run();
    return { state: 'read', read_to: iso(to), added: rows.length };
  } catch (err) {
    log('[traces] could not read Cloudflare:', String(err?.message ?? err).slice(0, 120));
    // The time is given back, so the next look covers it.
    if (before) await env.DB.prepare('UPDATE trace_sources SET read_to = ?, failed = ? WHERE name = ?').bind(before, iso(now), 'cloudflare').run().catch(() => {});
    return { state: 'failed' };
  }
}
