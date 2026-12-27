import { expect, test } from 'bun:test';
import { runInNewContext } from 'node:vm';
import { PAGE } from '../src/page.js';

function rowsPage() {
  const table = { style: {} };
  const nodes = new Map();
  const element = (id) => {
    if (!nodes.has(id)) nodes.set(id, { style: {}, value: '', querySelector: () => table });
    return nodes.get(id);
  };
  element('days').value = '7';
  const requests = [];
  const script = PAGE.match(/<script>([\s\S]*?)<\/script>/)[1];
  runInNewContext(script, {
    document: { getElementById: element },
    URLSearchParams,
    fetch(url) {
      const response = Promise.withResolvers();
      requests.push({ url, respond: response.resolve });
      return response.promise;
    },
  });
  requests.length = 0; // the page opens on Problems; these tests are about the rows
  const initial = element('tabrows').onclick();
  return { element, initial, requests, table };
}

const rows = (kind) => ({
  totals: [],
  events: [{ created: '2026-11-24T14:00:00Z', app: 'chat', kind, why: `${kind} trace`, route: '/ask' }],
});

test('an older response still parsing JSON cannot replace newer filtered rows', async () => {
  const { element, initial, requests } = rowsPage();
  const olderBody = Promise.withResolvers();
  const parsing = Promise.withResolvers();
  requests[0].respond({ ok: true, json: () => { parsing.resolve(); return olderBody.promise; } });
  await parsing.promise;

  element('kind').value = 'slow';
  const filtered = element('kind').onchange();
  expect(requests[1].url).toBe('/api/events?days=7&kind=slow');
  requests[1].respond({ ok: true, json: async () => rows('slow') });
  await filtered;

  olderBody.resolve(rows('error'));
  await initial;
  expect(element('rows').innerHTML).toContain('slow trace');
  expect(element('rows').innerHTML).not.toContain('error trace');
});

test('an older error cannot hide rows from a newer successful refresh', async () => {
  const { element, initial, requests, table } = rowsPage();
  const refreshed = element('go').onclick();
  requests[1].respond({ ok: true, json: async () => rows('slow') });
  await refreshed;

  requests[0].respond({ ok: false });
  await initial;
  expect(table.style.display).toBe('');
  expect(element('msg').textContent).toContain('also after its error is fixed');
  expect(element('rows').innerHTML).toContain('slow trace');
});

// ---- the first tab (docs/adr/0002) ----
const group = (extra) => ({ id: '0123456789abcdef', app: 'chat', repo: 'flisk-sh/chat', route: '/api/run', kind: 'error', why: 'TypeError: x', count: 3, last_24h: 3, statuses: {}, commits: [{ sha: 'abcdef1', count: 3 }], state: 'open', regressed: false, fix: null, first_seen: '2026-12-26T10:00:00.000Z', last_seen: '2026-12-26T12:00:00.000Z', sample: { why: 'TypeError: x', route: '/api/run' }, ...extra });
const problem = (g, extra) => ({ id: g.id, cause: null, section: 'broken', apps: [g.app], count: g.count, last_24h: 3, first_seen: g.first_seen, last_seen: g.last_seen, is_new: true, came_back: false, sign: 'open', pr: null, groups: [g], ...extra });
async function problemsPage(answer) {
  const nodes = new Map();
  const element = (id) => nodes.get(id) ?? nodes.set(id, { style: {}, value: '', innerHTML: '', textContent: '', querySelector: () => ({ style: {} }) }).get(id);
  const urls = [];
  runInNewContext(PAGE.match(/<script>([\s\S]*?)<\/script>/)[1], { document: { getElementById: element }, URLSearchParams, fetch: async (url) => { urls.push(url); return answer; } });
  await new Promise((r) => setTimeout(r, 0));
  return { element, urls };
}
const answer = (problems, gel = { state: 'off', at: null }) => ({ ok: true, json: async () => ({ days: 14, cloudflare: { state: 'off' }, gel, apps: ['chat'], problems }) });

test('the page opens on the problems and says how many need a repair', async () => {
  const pr = 'https://github.com/flisk-sh/chat/pull/7';
  const { element, urls } = await problemsPage(answer([problem(group()), problem(group({ fix: { status: 'fixing', pr }, sign: 'repairing' }), { section: 'fixing', sign: 'repairing', pr }), problem(group(), { section: 'fixed', sign: 'watching', pr })]));
  expect(urls).toEqual(['/api/problems?']);
  expect(element('sum').textContent).toBe('1 problem is not fixed yet. 1 is being repaired. 1 is fixed.');
  const html = element('plist').innerHTML;
  for (const part of ['Not fixed yet', '>new<', '>Fixed by<', '>✕ no fix yet<', '>↻ chat #7<', '>being repaired<', '>✓ chat #7<', '>fixed, being watched<', `href="${pr}"`, 'https://github.com/flisk-sh/chat/commit/abcdef1']) expect(html).toContain(part);
  expect(element('rows').innerHTML).toBe('');
});

test('nothing to repair is said plainly; a list of Gel that is missing is said too', async () => {
  const { element } = await problemsPage(answer([], { state: 'failed', at: null }));
  expect(element('sum').textContent).toBe('Nothing is waiting for a repair.');
  expect(element('pnote').textContent).toContain("Gel's list could not be read");
});

test('an error that stopped after a merge is not called repaired, and what an app wrote is escaped', async () => {
  const fix = { status: 'done', how: 'stopped after a merge', pr: null, came_back: false };
  const { element } = await problemsPage(answer([problem(group({ fix, sign: 'stopped', sample: { why: '<img src=x>', route: '/', detail: '<b>' } }), { section: 'quiet', sign: 'stopped' })]));
  const html = element('plist').innerHTML;
  expect(html).toContain('>no fix known<');
  expect(html).not.toContain('✓');
  expect(html).toContain('&lt;img src=x&gt;');
  expect(html).not.toContain('<b>');
});

test('signed out and a server error are told apart', async () => {
  expect((await problemsPage({ ok: false, status: 404 })).element('sum').textContent).toContain('Sign in');
  expect((await problemsPage({ ok: false, status: 500 })).element('sum').textContent).toContain('Try again');
});

test('a row has a column with the pull request that fixed it, and only what is not fixed is red', async () => {
  const { element, initial, requests } = rowsPage();
  const e = rows('error').events[0], pr = 'https://github.com/flisk-sh/chat/pull/7';
  requests[0].respond({ ok: true, json: async () => ({ totals: [], events: [{ ...e, now: { sign: 'fixed', pr } }, { ...e, now: { sign: 'open', pr: null } }, { ...e, now: null }] }) });
  await initial;
  const [fixed, open, none] = element('rows').innerHTML.split('</tr>');
  for (const part of ['<td class="fix"><a class="tag good"', `href="${pr}"`, '>✓ chat #7<', '>fixed<', 'k-error good']) expect(fixed).toContain(part);
  expect(open).toContain('>✕ no fix yet<');
  expect(open).toContain('k-error bad');
  expect(none).toContain('<td class="fix"><span class="dim">–</span></td>');
  expect(PAGE).toContain('<th>Fixed by</th>');
});

test('an error that came back names the pull request that did not help', async () => {
  const pr = 'https://github.com/flisk-sh/chat/pull/7';
  const { element } = await problemsPage(answer([problem(group({ sign: 'back' }), { sign: 'back', pr })]));
  expect(element('plist').innerHTML).toContain('✕ came back</span><span class="why">after <a');
  expect(element('plist').innerHTML).not.toContain('✓');
});

test('fixed without a known pull request says so, on both tabs', async () => {
  const says = '✓ fixed</span><span class="why">no pull request known<';
  const { element } = await problemsPage(answer([problem(group(), { section: 'fixed', sign: 'fixed' })]));
  expect(element('plist').innerHTML).toContain(says);
  const list = rowsPage();
  list.requests[0].respond({ ok: true, json: async () => ({ totals: [], events: [{ ...rows('error').events[0], now: { sign: 'fixed', pr: null } }] }) });
  await list.initial;
  expect(list.element('rows').innerHTML).toContain(says);
});
