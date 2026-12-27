// What stands behind an error group (docs/adr/0002). Pure: it reads the text of a group and says what it means; nothing here writes.
import { hash16, normalise } from './groups.js';
import { LIMITS, REPAIRS } from './limits.js';

/** Did a person get their answer? */
export const impactOf = (kind, cause) => (cause?.type === 'limit' || kind === 'capped' ? 'limit' : { rerouted: 'recovered', slow: 'slow' }[kind] ?? 'failed');

// The last part of a sentence is the error itself; what stands before it is where each app says it was ("[badges] list: Error: ...").
const coreOf = (why) => normalise(why).split(/:\s+/).at(-1).toLowerCase();
const SAYS_NOTHING = /^(?:a request |an error\b)/; // our own words for "we do not know": the same in every app and never one cause
const APPS = 3;

/** Gives every group its `cause` and `impact`. The same sentence in three or more apps is taken for one cause. */
export function addCauses(groups) {
  const apps = new Map();
  const cores = new Map();
  for (const g of groups) {
    if (g.limit || (g.kind !== 'error' && g.kind !== 'unexpected')) continue;
    const core = coreOf(g.why);
    if (core.length < 15 || SAYS_NOTHING.test(core)) continue;
    cores.set(g, core);
    apps.set(core, (apps.get(core) ?? new Set()).add(g.app));
  }
  return groups.map(({ limit, ...g }, i) => {
    const core = cores.get(groups[i]);
    const shared = core && apps.get(core).size >= APPS;
    const cause = limit ? { id: limit, type: 'limit', title: LIMITS[limit] } : shared ? { id: `shared-${hash16(core)}`, type: 'shared', title: g.why.split(/:\s+/).at(-1) } : null;
    return { ...g, cause, impact: impactOf(g.kind, cause) };
  });
}

const PROOF_MS = 24 * 3600_000; // a repair is called fixed after a day without the error
/** The groups of a limit whose cause was removed get that repair as their `fix`, unless Gel knows a repair of their own. */
export const addRepairs = (groups, now = Date.now()) => groups.map((g) => {
  const known = REPAIRS[g.cause?.id];
  if (!known || g.fix?.pr) return g;
  const proven = now - Date.parse(known.since) >= PROOF_MS;
  return { ...g, fix: { status: proven ? 'done' : 'checking', pr: known.pr, how: 'fixed', verdict: null, as: null, at: known.since, came_back: g.last_seen > known.since } };
});
