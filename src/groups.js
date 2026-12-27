// Error groups (docs/adr/0001). Pure: rows in, groups out. The rows are what the apps sent; nothing here writes.
import { limitOf, statusOf } from './limits.js';
import { repoOf } from './repos.js';

export const STATES = ['open', 'fixing', 'fixed', 'ignored'];

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const HEX_ID = /\b(?=[0-9a-f]*\d)[0-9a-f]{8,}\b/gi; // a hash or id: hex with at least one digit, so a word like "defaced" stays
const LONG_ID = /\b(?=[\w-]*\d)[\w-]{16,}\b/g;
const DURATION = /\b\d+(?:[.,]\d+)?\s?(?:ms|msec|milliseconds?|s|sec|secs|seconds?|min|mins|minutes?|h|hours?)\b/gi;

/** Text with what changes from one occurrence to the next taken out: ids, durations and numbers. */
export function normalise(text) {
  return String(text ?? '')
    .replaceAll(UUID, '<id>')
    .replaceAll(DURATION, '<time>')
    .replaceAll(HEX_ID, '<id>')
    .replaceAll(LONG_ID, '<id>')
    .replaceAll(/\d+/g, '<n>')
    .replaceAll(/\s+/g, ' ')
    .trim();
}

/** The place in our code, without line and column: "save index.js:120:7" becomes "save index.js". Empty when there is none. */
export const placeOf = (detail) => normalise(String(detail ?? '').replaceAll(/(?::\d+)+(?=\s|\)|$)/g, ''));

// Two 32-bit FNV-1a hashes with different starts: 16 hex characters, no async call, the same in every runtime. It names a group, it protects nothing.
export function hash16(text) {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x9e3779b9;
  for (const ch of String(text)) {
    for (const byte of new TextEncoder().encode(ch)) {
      a = Math.imul(a ^ byte, 0x01000193) >>> 0;
      b = Math.imul(b ^ byte, 0x85ebca6b) >>> 0;
      b = (b ^ (b >>> 13)) >>> 0;
    }
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** The stable key of one error: app, route, kind, the cleaned sentence and the place. */
export function fingerprint({ app, route, kind, why, detail }) {
  const key = { app: String(app), route: normalise(route), kind: String(kind), why: normalise(why), place: placeOf(detail) };
  return { ...key, id: hash16([key.app, key.route, key.kind, key.why, key.place].join('\u0001')) };
}

const earlier = (a, b) => (!a || b < a ? b : a);
const later = (a, b) => (!a || b > a ? b : a);

/**
 * rows: one per (app, route, kind, why, detail, sha) with { app, route, kind, why, detail, sha, first, last, events, recent, id }.
 * `limit` is for addCauses (src/causes.js), which takes it out again.
 * states: Map id -> { state, first_seen, changed }. Returns the groups, most events first.
 * A group marked "fixed" that was seen again after the mark is "open" again, with `regressed: true`.
 */
export function groupRows(rows, states = new Map()) {
  const groups = new Map();
  for (const r of rows) {
    const f = fingerprint(r);
    let g = groups.get(f.id);
    if (!g) groups.set(f.id, (g = { id: f.id, app: f.app, repo: repoOf(f.app, f.why), route: f.route, kind: f.kind, why: f.why, place: f.place, source: r.source ?? null, count: 0, last_24h: 0, statuses: {}, limit: limitOf(r), first_seen: '', last_seen: '', commits: new Map(), sample_id: 0 }));
    const events = Number(r.events) || 0;
    g.count += events;
    g.last_24h += Number(r.recent) || 0;
    const status = statusOf(r.why);
    if (status) g.statuses[status] = (g.statuses[status] ?? 0) + events;
    if (g.limit !== limitOf(r)) g.limit = null; // a limit only when every row says so
    if (!r.source) g.source = null; // one row from the app itself is enough: it is not known from Cloudflare alone
    g.first_seen = earlier(g.first_seen, r.first);
    g.last_seen = later(g.last_seen, r.last);
    if (Number(r.id) > g.sample_id) g.sample_id = Number(r.id);
    const key = r.sha || '';
    const c = g.commits.get(key) ?? { sha: r.sha || null, count: 0, first: '', last: '' };
    c.count += events;
    c.first = earlier(c.first, r.first);
    c.last = later(c.last, r.last);
    g.commits.set(key, c);
  }
  return [...groups.values()].map((g) => {
    const kept = states.get(g.id);
    const regressed = kept?.state === 'fixed' && g.last_seen > kept.changed;
    return {
      ...g,
      first_seen: kept?.first_seen ? earlier(g.first_seen, kept.first_seen) : g.first_seen,
      // oldest first: the first commit in the list is the first one this error was seen on
      commits: [...g.commits.values()].sort((x, y) => x.first.localeCompare(y.first)),
      state: regressed ? 'open' : kept?.state ?? 'open',
      regressed,
    };
  }).sort((x, y) => y.count - x.count || y.last_seen.localeCompare(x.last_seen) || x.id.localeCompare(y.id));
}
