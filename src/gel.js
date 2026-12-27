// What Gel does about an error group (docs/adr/0002). Trace watch in flisk-sh/gel publishes a status for each group id in a public file.
// Traces reads it and shows it. It never writes to Gel, and never changes a person's mark because of it.
const ID = /^[0-9a-f]{16}$/;
const STATUSES = new Set(['open', 'fixing', 'reverting', 'checking', 'looked', 'done', 'quiet']);
const PR = /^https:\/\/github\.com\/flisk-sh\/[\w.-]{1,100}\/pull\/\d{1,7}$/;
const VERDICTS = new Set(['repaired', 'outside', 'needs-owner', 'unclear', 'same']);
const HOWS = new Set(['fixed', 'reverted', 'marked', 'stopped after a merge']);
const time = (v) => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(v) && Number.isFinite(Date.parse(v)) ? v : null);

/**
 * The file as a Map: id -> { status, pr, how, verdict, as, at }. `pr` is the pull request that repairs it, or, for an error that is open again,
 * the one that did not help. `as` is the group with the same cause. A value that Traces does not know is left out.
 */
export function fixesOf(file) {
  const fixes = new Map();
  for (const [id, g] of Object.entries(file?.groups ?? {})) {
    if (!ID.test(id) || !STATUSES.has(g?.status)) continue;
    const pr = [g.pr, g.again].find((url) => PR.test(url)) ?? null;
    fixes.set(id, {
      status: g.status, pr, how: HOWS.has(g.how) ? g.how : null, again: PR.test(g.again),
      verdict: VERDICTS.has(g.verdict) ? g.verdict : null, as: ID.test(g.as) ? g.as : null,
      at: [g.status === 'checking' ? g.mergedAt : null, g.doneAt, g.lookedAt, g.mergedAt, g.listedAt, g.since].map(time).find(Boolean) ?? null,
    });
  }
  return fixes;
}

/** Reads the file, at most once in five minutes. Returns { state: 'off' | 'read' | 'failed', at, fixes }; it never throws. */
export async function readGel(env, { fetcher = fetch, log = console.error } = {}) {
  if (!env.GEL_LIST) return { state: 'off', at: null, fixes: new Map() };
  try {
    const res = await fetcher(env.GEL_LIST, { signal: AbortSignal.timeout(4000), cf: { cacheTtl: 300, cacheEverything: true } });
    if (!res.ok) throw new Error(`answered ${res.status}`);
    const file = await res.json();
    return { state: 'read', at: time(file?.at), fixes: fixesOf(file) };
  } catch (err) {
    log("[traces] could not read Gel's list:", String(err?.message ?? err).slice(0, 120));
    return { state: 'failed', at: null, fixes: new Map() };
  }
}

// "Done" and "it was repaired already" are over: an error seen after that came back. So did one that Gel lists again after a fix.
const over = (fix) => fix.status === 'done' || (fix.status === 'looked' && fix.verdict === 'repaired');

const LIVE_MS = 3600_000; // a merged repair is live within the hour, and Gel counts from there too
function seenAfter(g, fix) {
  if (!fix.at) return false;
  if (fix.status === 'checking') return Date.parse(g.last_seen) > Date.parse(fix.at) + LIVE_MS;
  return over(fix) && g.last_seen > fix.at;
}

/** The groups with `fix`. */
export const addFixes = (groups, fixes) => groups.map((g) => {
  const { again, ...fix } = fixes.get(g.id) ?? {};
  if (!fix.status) return { ...g, fix: null };
  return { ...g, fix: { ...fix, came_back: (again && fix.status === 'open') || seenAfter(g, fix) } };
});
