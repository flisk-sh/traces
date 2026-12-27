// The first page (docs/adr/0002): one line for each cause, what needs a repair first. Pure: groups in, problems out.
const HOUR = 3600_000;
const QUIET_MS = 24 * HOUR;
const REPORT_MS = 72 * HOUR; // a course step is reported once, so a day without it says nothing
export const SECTIONS = ['broken', 'fixing', 'limits', 'fixed', 'quiet']; // the most urgent first

const UNDERWAY = new Set(['fixing', 'reverting']);
const REPAIRED = new Set(['fixed', 'reverted']); // "stopped after a merge" is no repair: the error went silent and nobody knows why
const CLOUDFLARE_MS = 48 * HOUR; // a row from Cloudflare has the time when the look began, which can be hours before the error
function quietAfter(g) {
  if (g.app === 'learn' && g.kind === 'unexpected') return REPORT_MS;
  return g.source === 'cloudflare' ? CLOUDFLARE_MS : QUIET_MS;
}

/** Does Gel's list say that its pull request repaired the error, and did the error stay away since? */
const gelRepaired = (g) => !g.fix?.came_back
  && (g.fix?.status === 'checking' || (g.fix?.status === 'done' && REPAIRED.has(g.fix.how)) || g.fix?.verdict === 'repaired');
const isFixed = (g) => g.state === 'fixed' || (g.state !== 'fixing' && !g.regressed && gelRepaired(g));

/** The pull request to show beside the sign. A person who marks an error fixed does not say by what, so one that is open or did not help gets no credit. */
export const prOf = (g) => (g.state === 'fixed' && !gelRepaired(g) ? null : g.fix?.pr ?? null);

/**
 * One word for how an error stands now, for its row and its problem: 'aside' (a person said so), 'fixed', 'watching' (repaired, and it has to
 * stay away), 'repairing', 'back' (seen after its repair), 'limit', 'owner', 'answered' (a detour or a wait), 'stopped' (silent, no repair known), 'open'.
 */
export function signOf(g, now) {
  if (g.state === 'ignored') return 'aside';
  if (isFixed(g)) return g.state !== 'fixed' && g.fix.status === 'checking' ? 'watching' : 'fixed';
  if (g.state === 'fixing' || UNDERWAY.has(g.fix?.status)) return 'repairing';
  if (g.regressed || g.fix?.came_back) return 'back';
  if (g.impact === 'limit' || g.fix?.verdict === 'outside') return 'limit';
  if (g.fix?.verdict === 'needs-owner') return 'owner';
  if (g.impact !== 'failed') return 'answered';
  return sectionOf(g, now) === 'quiet' ? 'stopped' : 'open';
}

/** Where one group belongs. */
export function sectionOf(g, now) {
  if (g.state === 'ignored') return 'quiet';
  if (isFixed(g)) return 'fixed';
  if (g.state === 'fixing' || UNDERWAY.has(g.fix?.status)) return 'fixing';
  if (now - Date.parse(g.last_seen) > quietAfter(g)) return 'quiet';
  if (g.impact !== 'failed' || g.fix?.verdict === 'outside') return 'limits';
  return g.fix?.status === 'done' && !g.fix.came_back ? 'quiet' : 'broken';
}

const min = (list, f) => list.map(f).reduce((a, b) => (b < a ? b : a));
const max = (list, f) => list.map(f).reduce((a, b) => (b > a ? b : a));
const sum = (list, f) => list.reduce((n, g) => n + f(g), 0);

/** Groups of one cause become one problem, in the most urgent section of any of them. */
export function problemsOf(groups, now = Date.now()) {
  const byCause = new Map();
  const byId = new Map(groups.map((g) => [g.id, g]));
  for (const g of groups) {
    const same = byId.get(g.fix?.as) ?? g; // Gel looked and found the cause of another group
    const key = same.cause?.id ?? same.id;
    byCause.set(key, [...(byCause.get(key) ?? []), g]);
  }
  const today = new Date(now - QUIET_MS).toISOString();
  return [...byCause].map(([id, found]) => {
    const list = found.toSorted((a, b) => (b.id === id) - (a.id === id)); // the group that names the problem comes first
    const own = list.filter((g) => !(byId.has(g.fix?.as) && g.fix.as !== g.id)); // what Gel took for another group follows that one
    const signed = list.map((g) => ({ ...g, sign: signOf(g, now), pr: prOf(g) }));
    const section = SECTIONS[Math.min(...(own.length ? own : list).map((g) => SECTIONS.indexOf(sectionOf(g, now))))];
    const lead = signed.find((g) => own.some((o) => o.id === g.id) && sectionOf(g, now) === section) ?? signed[0]; // the one that put it there speaks for it
    const first_seen = min(list, (g) => g.first_seen);
    return {
      id,
      cause: list[0].cause,
      section,
      sign: lead.sign,
      pr: lead.pr,
      apps: [...new Set(list.map((g) => g.app))].sort((a, b) => a.localeCompare(b)),
      count: sum(list, (g) => g.count),
      last_24h: sum(list, (g) => g.last_24h),
      first_seen,
      last_seen: max(list, (g) => g.last_seen),
      is_new: first_seen >= today,
      came_back: list.some((g) => g.regressed || g.fix?.came_back),
      groups: signed,
    };
  }).sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section) || b.last_24h - a.last_24h || b.last_seen.localeCompare(a.last_seen) || a.id.localeCompare(b.id));
}
