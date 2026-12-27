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
  expect(element('msg').textContent).toBe('');
  expect(element('rows').innerHTML).toContain('slow trace');
});

// ---- the first tab (docs/adr/0002) ----
const group = (extra) => ({ id: '0123456789abcdef', app: 'chat', repo: 'flisk-sh/chat', route: '/api/run', kind: 'error', why: 'TypeError: x', count: 3, last_24h: 3, statuses: {}, commits: [{ sha: 'abcdef1', count: 3 }], state: 'open', regressed: false, fix: null, first_seen: '2026-12-26T10:00:00.000Z', last_seen: '2026-12-26T12:00:00.000Z', sample: { why: 'TypeError: x', route: '/api/run' }, ...extra });
const problem = (g, extra) => ({ id: g.id, cause: null, section: 'broken', apps: [g.app], count: g.count, last_24h: 3, first_seen: g.first_seen, last_seen: g.last_seen, is_new: true, came_back: false, groups: [g], ...extra });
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
  const { element, urls } = await problemsPage(answer([problem(group()), problem(group({ fix: { status: 'fixing', pr, came_back: false } }), { section: 'fixing' })]));
  expect(urls).toEqual(['/api/problems?']);
  expect(element('sum').textContent).toBe('1 problem needs a repair. 1 is being repaired.');
  const html = element('plist').innerHTML;
  for (const part of ['Needs a repair', '>new<', 'repair open', `href="${pr}"`, 'chat#7', 'https://github.com/flisk-sh/chat/commit/abcdef1']) expect(html).toContain(part);
  expect(element('rows').innerHTML).toBe('');
});

test('nothing to repair is said plainly; a list of Gel that is missing is said too', async () => {
  const { element } = await problemsPage(answer([], { state: 'failed', at: null }));
  expect(element('sum').textContent).toBe('Nothing needs a repair.');
  expect(element('pnote').textContent).toContain("Gel's list could not be read");
});

test('an error that stopped after a merge is not called repaired, and what an app wrote is escaped', async () => {
  const fix = { status: 'done', how: 'stopped after a merge', pr: null, came_back: false };
  const { element } = await problemsPage(answer([problem(group({ fix, sample: { why: '<img src=x>', route: '/', detail: '<b>' } }), { section: 'quiet' })]));
  const html = element('plist').innerHTML;
  expect(html).toContain('>stopped<');
  expect(html).not.toContain('>repaired<');
  expect(html).toContain('&lt;img src=x&gt;');
  expect(html).not.toContain('<b>');
});

test('signed out and a server error are told apart', async () => {
  expect((await problemsPage({ ok: false, status: 404 })).element('sum').textContent).toContain('Sign in');
  expect((await problemsPage({ ok: false, status: 500 })).element('sum').textContent).toContain('Try again');
});
