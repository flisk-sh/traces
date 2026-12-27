// The first page (docs/adr/0002): one line for each cause, what needs a repair first. Pure: groups in, problems out.
const HOUR = 3600_000;
const QUIET_MS = 24 * HOUR;
const REPORT_MS = 72 * HOUR; // a course step is reported once, so a day without it says nothing
export const SECTIONS = ['broken', 'fixing', 'limits', 'quiet'];

const UNDERWAY = new Set(['fixing', 'reverting', 'checking']);
const CLOUDFLARE_MS = 48 * HOUR; // a row from Cloudflare has the time when the look began, which can be hours before the error
function quietAfter(g) {
  if (g.app === 'learn' && g.kind === 'unexpected') return REPORT_MS;
  return g.source === 'cloudflare' ? CLOUDFLARE_MS : QUIET_MS;
}

/** Where one group belongs. */
export function sectionOf(g, now) {
  if (g.state === 'fixed' || g.state === 'ignored') return 'quiet';
  if (g.state === 'fixing' || UNDERWAY.has(g.fix?.status)) return 'fixing';
  if (now - Date.parse(g.last_seen) > quietAfter(g)) return 'quiet';
  if (g.impact !== 'failed' || g.fix?.verdict === 'outside') return 'limits';
  return !g.fix?.came_back && (g.fix?.status === 'done' || g.fix?.verdict === 'repaired') ? 'quiet' : 'broken';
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
    const first_seen = min(list, (g) => g.first_seen);
    return {
      id,
      cause: list[0].cause,
      section: SECTIONS[Math.min(...(own.length ? own : list).map((g) => SECTIONS.indexOf(sectionOf(g, now))))],
      apps: [...new Set(list.map((g) => g.app))].sort((a, b) => a.localeCompare(b)),
      count: sum(list, (g) => g.count),
      last_24h: sum(list, (g) => g.last_24h),
      first_seen,
      last_seen: max(list, (g) => g.last_seen),
      is_new: first_seen >= today,
      came_back: list.some((g) => g.regressed || g.fix?.came_back),
      groups: list,
    };
  }).sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section) || b.last_24h - a.last_24h || b.last_seen.localeCompare(a.last_seen) || a.id.localeCompare(b.id));
}
