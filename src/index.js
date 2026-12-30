import { PAGE } from './page.js';
import { notFoundPage } from './not-found.js';
import { ICON_SVG, FAVICON_ICO_BASE64, TOUCH_PNG_BASE64 } from './icon.js';
import { buildGraph } from './graph.js';
import { codeOf, computerOf, groupBuilds } from './builds.js';
import { fingerprint, groupRows, STATES } from './groups.js';
import { addCauses, addRepairs } from './causes.js';
import { addFixes, readGel } from './gel.js';
import { problemsOf, prOf, signOf } from './problems.js';

import { jobMayRead } from './job-token.js';
import { readCloudflare } from './cloudflare.js';
import { isOldTab } from './old-tab.js';
import { auth as session, readPerson, readSession, mayRead, siteOf } from './session.js';
export const KINDS = ['error', 'rerouted', 'slow', 'unexpected', 'capped', 'sampled']; // sampled: a normal request a client chose to keep, to compare problems against
export const KEEP_DAYS = 14;
export const PER_MINUTE = 100; // rows a minute per app: a storm of errors cannot fill D1
const FIELDS = ['route', 'kind', 'why', 'expected', 'actual', 'model', 'effort', 'ms', 'status', 'detail', 'lang', 'req', 'sha', 'tokens', 'cost_micro'];
// Anything that could carry a person's words or secrets is refused, not stored.
const FORBIDDEN = /^(prompt|prompts|answer|messages?|content|text|key|token|secret|password|login|email|body)$/i;

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
// Provider errors echo part of the key ("key_gl8C********hRTv"); never keep any piece of one.
const SECRET = /\b(?:sk|pk|key|ghp|gho|xox[abp])[-_][A-Za-z0-9*_-]{4,}|\b[A-Za-z0-9]{4,}\*{3,}[A-Za-z0-9]*|Bearer\s+\S+/g;
export const scrub = (s) => String(s).replace(SECRET, '[key hidden]');
const cut = (v, n) => (v == null ? null : scrub(v).slice(0, n));
const num = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.round(Number(v)) : null);

// "chat:abc,inference:def" -> the app a key belongs to, or null.
export function appForKey(env, given) {
  if (!given) return null;
  for (const pair of String(env.TRACE_KEYS || '').split(',')) {
    const i = pair.indexOf(':');
    if (i > 0 && pair.slice(i + 1) === given) return pair.slice(0, i).trim();
  }
  // One secret per app: TRACE_KEY_BRAIN=<key> belongs to "brain". Adds an app without rewriting TRACE_KEYS.
  for (const [name, value] of Object.entries(env)) {
    const m = /^TRACE_KEY_([A-Z0-9_]+)$/.exec(name);
    if (m && typeof value === 'string' && value && value === given) return m[1].toLowerCase();
  }
  return null;
}

const nonNegative = (v) => { const n = num(v); return n !== null && n >= 0 ? n : null; };

// Checks one event. Returns { event } or { error }.
export function validate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'send a JSON object' };
  for (const k of Object.keys(body)) {
    if (FORBIDDEN.test(k)) return { error: `field "${k}" is never stored` };
    if (!FIELDS.includes(k)) return { error: `unknown field "${k}"` };
  }
  if (!KINDS.includes(body.kind)) return { error: `kind must be one of ${KINDS.join(', ')}` };
  if (!body.route || !body.why) return { error: 'route and why are required' };
  return {
    event: {
      route: cut(body.route, 120),
      kind: body.kind,
      why: cut(body.why, 200),
      expected: cut(body.expected, 120),
      actual: cut(body.actual, 200),
      model: cut(body.model, 80),
      effort: cut(body.effort, 20),
      ms: num(body.ms),
      status: num(body.status),
      detail: cut(body.detail, 200),
      lang: /^[a-z]{2}$/i.test(String(body.lang || '')) ? String(body.lang).toLowerCase() : null,
      // Follow one request across apps, tie a row to a release, and count what a model call cost. Ids and numbers only, never text.
      req: /^[A-Za-z0-9_-]{8,64}$/.test(String(body.req || '')) ? String(body.req) : null,
      sha: /^[0-9a-f]{7,40}$/i.test(String(body.sha || '')) ? String(body.sha).toLowerCase() : null,
      tokens: nonNegative(body.tokens),
      cost_micro: nonNegative(body.cost_micro), // millionths of a US dollar
    },
  };
}

const hits = new Map(); // per isolate: app -> { minute, n }
export function overLimit(app, now = Date.now(), limit = PER_MINUTE) {
  const minute = Math.floor(now / 60000);
  const h = hits.get(app);
  if (!h || h.minute !== minute) { hits.set(app, { minute, n: 1 }); return false; }
  h.n++;
  return h.n > limit;
}
export const resetLimits = () => { hits.clear(); lastCleanup = 0; };

// Keep distinct reroute destinations and languages intact for the graph, and the computer type of a failed build.
export async function record(env, app, e, now = new Date()) {
  const at = now.toISOString();
  const since = new Date(now.getTime() - 60000).toISOString();
  const computer = e.kind === 'unexpected' && codeOf(e.why) ? computerOf(e.actual) : 'unknown';
  const sameComputer = computer === 'unknown' ? null : ` computer=${computer} `;
  const same = await env.DB.prepare(`SELECT id FROM traces
    WHERE app = ? AND route = ? AND kind = ? AND why = ? AND last >= ?
      AND (kind <> 'rerouted' OR (actual IS ? AND lang IS ?))
      AND (? IS NULL OR instr(' ' || actual || ' ', ?) > 0)
    ORDER BY id DESC LIMIT 1`)
    .bind(app, e.route, e.kind, e.why, since, e.actual ?? null, e.lang ?? null, sameComputer, sameComputer)
    .first();
  if (same) {
    await env.DB.prepare('UPDATE traces SET n = n + 1, last = ? WHERE id = ?').bind(at, same.id).run();
    return { merged: true };
  }
  const legacy = [at, app, e.route, e.kind, e.why, e.expected, e.actual, e.model, e.effort, e.ms, e.status, e.detail, e.lang ?? null];
  try {
    await env.DB.prepare('INSERT INTO traces (created, app, route, kind, why, expected, actual, model, effort, ms, status, detail, lang, req, sha, tokens, cost_micro, n, last) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)')
      .bind(...legacy, e.req ?? null, e.sha ?? null, e.tokens ?? null, e.cost_micro ?? null, at)
      .run();
  } catch (err) {
    // The table was made before req, sha, tokens and cost_micro existed (migrations/ adds them): keep the row, drop only those four.
    if (!/no column named|no such column/i.test(String(err?.message))) throw err;
    await env.DB.prepare('INSERT INTO traces (created, app, route, kind, why, expected, actual, model, effort, ms, status, detail, lang, n, last) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)')
      .bind(...legacy, at)
      .run();
  }
  return { merged: false };
}

export async function cleanup(env, now = new Date()) {
  const before = new Date(now.getTime() - KEEP_DAYS * 86400000).toISOString();
  await env.DB.prepare('DELETE FROM traces WHERE created < ?').bind(before).run();
}

// Failed builds of the last `days`, against the `days` before that. Follows the app filter, never the kind filter.
// The period before is only compared while all of it is still kept.
async function failedBuilds(env, days, app, now) {
  const compare = days * 2 <= KEEP_DAYS;
  const since = new Date(now - days * 86400000).toISOString();
  const from = compare ? new Date(now - 2 * days * 86400000).toISOString() : since;
  const where = ['created >= ?', "kind = 'unexpected'", "why LIKE 'build.%:%'"];
  const args = [since, since, from];
  if (app) { where.push('app = ?'); args.push(app); }
  const rows = await env.DB.prepare(`SELECT why, actual, SUM(CASE WHEN created >= ? THEN n ELSE 0 END) AS count, SUM(CASE WHEN created < ? THEN n ELSE 0 END) AS previous, MAX(last) AS last FROM traces WHERE ${where.join(' AND ')} GROUP BY why, actual`).bind(...args).all();
  return groupBuilds(rows.results, compare);
}

// Who may read: a signed-in login from ADMIN_LOGINS (the page), or Authorization: Bearer <ADMIN_KEY> (scripts). One rule for every /api/ read.
export async function mayReadApi(request, env) {
  const key = env.ADMIN_KEY || '';
  const given = (request.headers.get('authorization') || '').replace(/^Bearer /, '');
  return Boolean(key && given === key) || Boolean(await readSession(env, request));
}

// GET /api/events?days=7&app=chat&kind=rerouted: a signed-in login from ADMIN_LOGINS (the page), or Authorization: Bearer <ADMIN_KEY> (scripts)
export async function events(request, env) {
  if (!(await mayReadApi(request, env))) return json(404, { error: 'not found' });
  const q = new URL(request.url).searchParams;
  const kind = q.get('kind');
  if (kind !== null && !KINDS.includes(kind)) return json(400, { error: `kind must be one of ${KINDS.join(', ')}` });
  const days = Math.min(KEEP_DAYS, Math.max(1, Number(q.get('days')) || 7));
  const now = Date.now();
  const since = new Date(now - days * 86400000).toISOString();
  const where = ['created >= ?'];
  const args = [since];
  if (q.get('app')) { where.push('app = ?'); args.push(q.get('app')); }
  if (kind !== null) { where.push('kind = ?'); args.push(kind); }
  if (/^[A-Za-z0-9_-]{8,64}$/.test(q.get('req') || '')) { where.push('req = ?'); args.push(q.get('req')); }
  const rows = await env.DB.prepare(`SELECT id, created, last, app, route, kind, why, expected, actual, model, effort, ms, status, detail, lang, req, sha, tokens, cost_micro, n FROM traces WHERE ${where.join(' AND ')} ORDER BY created DESC, id DESC LIMIT 100`).bind(...args).all();
  const totals = await env.DB.prepare('SELECT app, kind, SUM(n) AS events FROM traces WHERE created >= ? GROUP BY app, kind ORDER BY events DESC').bind(since).all();
  const builds = await failedBuilds(env, days, q.get('app'), now);
  // How each error stands now. Always from all days, as on the first page, so that both say the same.
  const { groups: known } = await explained(env, {});
  const stands = new Map(known.map((g) => [g.id, { sign: signOf(g, now), pr: prOf(g) }]));
  return json(200, { days, builds, totals: totals.results, events: rows.results.map((r) => ({ ...r, now: stands.get(fingerprint(r).id) ?? null })) });
}

// GET /api/graph?days=7&app=chat: counts of every reroute by day, reason, model, destination and language, for the Graph tab. Same access as /api/events.
export async function graph(request, env) {
  if (!(await mayReadApi(request, env))) return json(404, { error: 'not found' });
  const q = new URL(request.url).searchParams;
  const days = Math.min(KEEP_DAYS, Math.max(1, Number(q.get('days')) || 7));
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const where = ["created >= ?", "(kind = 'rerouted' OR (kind = 'error' AND expected = 'wolf'))"];
  const args = [since];
  if (q.get('app')) { where.push('app = ?'); args.push(q.get('app')); }
  const rows = await env.DB.prepare(`SELECT created, kind, why, actual, detail, lang, n FROM traces WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT 5000`).bind(...args).all();
  return json(200, { days, ...buildGraph(rows.results) });
}

// What people decided about groups: id -> { state, first_seen, changed }. Empty where the table is not there yet, so reading still works.
async function decisions(env) {
  try {
    const { results } = await env.DB.prepare('SELECT id, state, first_seen, changed FROM trace_groups').bind().all();
    return new Map(results.map((r) => [r.id, r]));
  } catch (err) {
    if (/no such table/i.test(String(err?.message))) return new Map();
    throw err;
  }
}

const GROUP_LIMIT = 100;
const SAMPLED_LIMIT = 500;
const SAMPLE_FIELDS = 'id, created, last, route, kind, why, expected, actual, model, effort, ms, status, detail, lang, req, sha';

// The groups of the last `days` days, computed from the rows (docs/adr/0001): one read of the rows, one of the decisions, one of the sample rows.
export async function loadGroups(env, { days = KEEP_DAYS, now = Date.now(), sampled = false } = {}) {
  const since = new Date(now - days * 86400000).toISOString();
  const where = ['created >= ?', sampled ? "kind = 'sampled'" : "kind <> 'sampled'"];
  const args = [new Date(now - 86400000).toISOString(), since];
  const rows = await env.DB.prepare(`SELECT app, route, kind, why, detail, sha, source, MIN(created) AS first, MAX(last) AS last, SUM(n) AS events, SUM(CASE WHEN last >= ? THEN n ELSE 0 END) AS recent, MAX(id) AS id FROM traces WHERE ${where.join(' AND ')} GROUP BY app, route, kind, why, detail, sha, source ORDER BY events DESC LIMIT 5000`).bind(...args).all();
  return groupRows(rows.results, await decisions(env));
}

// The latest row of each group, for its full words. One parameter for all ids: D1 allows 100.
async function withSamples(env, list) {
  const ids = [...new Set(list.map((g) => g.sample_id))];
  const rows = ids.length ? (await env.DB.prepare(`SELECT ${SAMPLE_FIELDS} FROM traces WHERE id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(ids)).all()).results : [];
  const samples = new Map(rows.map((r) => [r.id, r]));
  return list.map(({ sample_id, ...g }) => ({ ...g, sample: samples.get(sample_id) ?? null }));
}

// Groups with what stands behind them and what Gel does about them (docs/adr/0002). A cause can be in several apps, so it is found over all
// of them, and the app and the kind are chosen after that.
async function explained(env, { days, app, kind = null }) {
  const [all, gel] = await Promise.all([loadGroups(env, { days, sampled: kind === 'sampled' }), readGel(env)]);
  const groups = addRepairs(addFixes(addCauses(all), gel.fixes)).filter((g) => (!app || g.app === app) && (!kind || g.kind === kind));
  return { groups, apps: [...new Set(all.map((g) => g.app))].sort((a, b) => a.localeCompare(b)), gel: { state: gel.state, at: gel.at } };
}

// GET /api/problems?app=chat: the first page, one line for each cause over all days that are kept. For a signed-in person or ADMIN_KEY.
// Always all days: with fewer, an error that was there before would look new.
export async function problems(request, env) {
  if (!(await mayReadApi(request, env))) return json(404, { error: 'not found' });
  const app = new URL(request.url).searchParams.get('app');
  const cloudflare = await readCloudflare(env, { scrub });
  const { groups: all, apps, gel } = await explained(env, { app });
  return json(200, { days: KEEP_DAYS, cloudflare, gel, apps, problems: problemsOf(await withSamples(env, all)) });
}

// GET /api/groups?days=14&app=chat&kind=error&state=open: the error groups. Same access as /api/events (mayReadApi), and
// also one GitHub Actions job that proves itself with GitHub's own token (connectors ADR 0150). That job can read nothing else here.
export async function groups(request, env) {
  if (!(await mayReadApi(request, env)) && !(await jobMayRead(request, env))) return json(404, { error: 'not found' });
  const q = new URL(request.url).searchParams;
  const kind = q.get('kind');
  if (kind !== null && !KINDS.includes(kind)) return json(400, { error: `kind must be one of ${KINDS.join(', ')}` });
  const state = q.get('state');
  if (state !== null && !STATES.includes(state)) return json(400, { error: `state must be one of ${STATES.join(', ')}` });
  const days = Math.min(KEEP_DAYS, Math.max(1, Number(q.get('days')) || KEEP_DAYS));
  const cloudflare = await readCloudflare(env, { scrub });
  const { groups: all, gel } = await explained(env, { days, app: q.get('app') || null, kind });
  // Summaries of websites are several for each website, and a cut list would leave some websites out.
  const shown = all.filter((g) => !state || g.state === state).slice(0, kind === 'sampled' ? SAMPLED_LIMIT : GROUP_LIMIT);
  return json(200, { days, cloudflare, gel, total: all.length, groups: await withSamples(env, shown) });
}

// POST /api/groups/state { id, state }: a person (or a job later) says a group is fixing, fixed, ignored, or open again. Same access as reading.
// Only a group that has rows now, or one that already has a decision, can be marked, so the table cannot fill with made-up ids.
export async function setGroupState(request, env) {
  if (!(await mayReadApi(request, env))) return json(404, { error: 'not found' });
  // A form post from another site cannot send this type without the browser asking first, which Traces never answers.
  if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) return json(415, { error: 'send application/json' });
  let body = null;
  try { body = JSON.parse((await request.text()) || '{}'); } catch { /* falls through */ }
  if (!body || typeof body.id !== 'string' || !/^[0-9a-f]{16}$/.test(body.id)) return json(400, { error: 'id must be a group id' });
  if (!STATES.includes(body.state)) return json(400, { error: `state must be one of ${STATES.join(', ')}` });
  const known = await decisions(env);
  const group = (await loadGroups(env)).find((g) => g.id === body.id);
  if (!group && !known.has(body.id)) return json(404, { error: 'no such group' });
  if (body.state === 'open') {
    if (known.has(body.id)) await env.DB.prepare('DELETE FROM trace_groups WHERE id = ?').bind(body.id).run();
    return json(200, { ok: true, id: body.id, state: 'open' });
  }
  const at = new Date().toISOString();
  const first = [group?.first_seen, known.get(body.id)?.first_seen].filter(Boolean).reduce((a, b) => (a < b ? a : b), at);
  try {
    await env.DB.prepare('INSERT INTO trace_groups (id, state, app, first_seen, changed) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET state = excluded.state, changed = excluded.changed, first_seen = excluded.first_seen')
      .bind(body.id, body.state, group?.app ?? 'unknown', first, at).run();
  } catch (err) {
    if (/no such table/i.test(String(err?.message))) return json(503, { error: 'the trace_groups table is not there yet' });
    throw err;
  }
  return json(200, { ok: true, id: body.id, state: body.state });
}

// Sign-in through login.flisk.si. /auth/start sends the person there; /auth/done checks the token and sets our cookie.
export async function auth(request, env) {
  const url = new URL(request.url);
  const site = siteOf(env, request);
  const page = (msg, status) => new Response(`<!doctype html><meta charset="utf-8"><title>Traces sign-in</title><script src="https://flisk.si/assets/bar.js" defer></script><script src="https://flisk.si/assets/footer.js" defer></script><link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1"><style>body{font:400 16px/1.6 "Flisk Sans",system-ui,sans-serif}</style><p>${msg} <a href="/">Back</a></p>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  if (url.pathname === '/auth/start') {
    if (!session.ready(env)) return page('Sign-in is not set up yet.', 503);
    return session.start(request, site, { next: '/' });
  }
  if (url.pathname === '/auth/done') {
    const { user, next } = session.ready(env) ? await session.done(request, site) : { user: null, next: '/' };
    if (!user) return page('The sign-in link expired. Start again.', 400);
    if (!mayRead(env, user.login)) return page('This GitHub account may not read traces.', 403);
    return session.finish(site, user, next);
  }
  // /auth/signout. A page that was opened as one account does not sign out another that was switched to later (src/old-tab.js).
  if (await isOldTab(request, env, url.searchParams.get('as'))) return new Response(null, { status: 303, headers: { location: '/' } });
  return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': session.signOut(site) } });
}

let lastCleanup = 0;
const APP = /^[a-z][a-z0-9-]{1,39}$/;
// One event of one known app. Returns { status, body }, the same for a key and for a binding.
async function take(env, app, body, ctx) {
  if (overLimit(app)) return { status: 429, body: { error: 'too many traces this minute' } };
  const v = validate(body);
  if (v.error) return { status: 400, body: { error: v.error } };
  const out = await record(env, app, v.event);
  const t = Date.now();
  if (t - lastCleanup > 3600000) { lastCleanup = t; const job = cleanup(env).catch(() => {}); if (ctx?.waitUntil) ctx.waitUntil(job); else await job; }
  return { status: 200, body: { ok: true, ...out } };
}

export async function ingest(request, env, ctx) {
  const app = appForKey(env, (request.headers.get('authorization') || '').replace(/^Bearer /, ''));
  if (!app) return json(401, { error: 'bad key' });
  let body = null;
  try { body = JSON.parse((await request.text()) || '{}'); } catch { /* falls to validate */ }
  const res = await take(env, app, body, ctx);
  return json(res.status, res.body);
}

// The key-free way in (flisk-sh/connectors ADR 0149): src/worker.js calls this for a service binding. `props` comes from the calling
// Worker's own wrangler.toml and Cloudflare vouches for it, so the app's name is read from there and never from the event.
export async function report(env, props, event, ctx) {
  const app = props?.app;
  if (typeof app !== 'string' || !APP.test(app)) return { ok: false, error: 'the binding must name its app: props = { app = "<name>" }' };
  return { ok: false, ...(await take(env, app, event, ctx)).body };
}

export const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// The org bar reads the signed-in login from [data-flisk-login]. Only an allowed, signed-in person gets it; the page is no-store already.
// data-flisk-as is the account the page was drawn for: the bar sends it as ?as= with its Log out.
async function pageFor(request, env) {
  const user = await readPerson(env, request);
  return PAGE.replace('<!--LOGIN-->', user ? `<i id="me" data-id="${user.id}" hidden></i><span data-flisk-login data-flisk-as="${user.id}" hidden>${escHtml(user.login)}</span>` : '');
}

const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const ICONS = {
  '/icon.svg': () => new Response(ICON_SVG, { headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=86400' } }),
  '/favicon.ico': () => new Response(bytes(FAVICON_ICO_BASE64), { headers: { 'content-type': 'image/x-icon', 'cache-control': 'public, max-age=86400' } }),
  '/apple-touch-icon.png': () => new Response(bytes(TOUCH_PNG_BASE64), { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } }),
};

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (ICONS[pathname] && request.method === 'GET') return ICONS[pathname]();
    if (pathname === '/v1/trace' && request.method === 'POST') return ingest(request, env, ctx);
    if (pathname.startsWith('/auth/') && request.method === 'GET') return auth(request, env);
    if (pathname.startsWith('/api/') && (await isOldTab(request, env))) return json(409, { error: 'You switched to another account in another tab. Reload this page.' });
    if (pathname === '/api/graph' && request.method === 'GET') return graph(request, env);
    if (pathname === '/api/events' && request.method === 'GET') return events(request, env);
    if (pathname === '/api/problems' && request.method === 'GET') return problems(request, env);
    if (pathname === '/api/groups' && request.method === 'GET') return groups(request, env);
    if (pathname === '/api/groups/state' && request.method === 'POST') return setGroupState(request, env);
    if (pathname === '/' && request.method === 'GET') return new Response(await pageFor(request, env), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline' https://flisk.sh https://flisk.si; style-src 'unsafe-inline' https://flisk.si; img-src 'self' https://flisk.si data:; font-src https://raw.githubusercontent.com https://flisk.si data:; connect-src 'self' https://analytics.flisk.si https://flisk.si" } });
    // A person who followed a wrong link gets a page with a way back; a program gets JSON.
    if ((request.method === 'GET' || request.method === 'HEAD') && !/^\/(api|v1)\//.test(pathname)) return notFoundPage(request.method);
    return json(404, { error: 'not found' });
  },
  async scheduled(_event, env) {
    await cleanup(env);
  },
};
