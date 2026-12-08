// Failed builds: kind "unexpected" rows whose why starts "build.<code>:". Pure: it groups what is already in D1.
// actual is the sender's fixed vocabulary, e.g. "computer=browser steps=8/8 published=0".
export const codeOf = (why) => /^(build\.[a-z0-9_]+):/.exec(String(why || ''))?.[1] || null;
export const computerOf = (actual) => /(?:^|\s)computer=(browser|fleet|none)(?=\s|$)/.exec(String(actual || ''))?.[1] || 'unknown';

// rows: { why, actual, count, previous, last }. compare is false when the period before is no longer kept.
export function groupBuilds(rows = [], compare = false) {
  const byCode = new Map();
  for (const r of rows) {
    const code = codeOf(r.why);
    if (!code) continue;
    if (!byCode.has(code)) byCode.set(code, { code, count: 0, previous: compare ? 0 : null, last: '', computers: {} });
    const g = byCode.get(code);
    const n = Number(r.count) || 0;
    g.count += n;
    if (compare) g.previous += Number(r.previous) || 0;
    if (r.last > g.last) g.last = r.last;
    if (n) { const c = computerOf(r.actual); g.computers[c] = (g.computers[c] || 0) + n; }
  }
  const groups = [...byCode.values()].sort((a, b) => b.count - a.count || b.previous - a.previous || a.code.localeCompare(b.code));
  const sum = (k) => groups.reduce((n, g) => n + g[k], 0);
  return { total: sum('count'), previous: compare ? sum('previous') : null, groups };
}
