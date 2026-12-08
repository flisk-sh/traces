import { test, expect, beforeEach } from 'bun:test';
import { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import worker, { validate, record, resetLimits } from '../src/index.js';
import { codeOf, computerOf, groupBuilds } from '../src/builds.js';
import { PAGE } from '../src/page.js';

function d1() {
  const db = new Database(':memory:');
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  return {
    raw: db,
    prepare: (sql) => ({
      bind: (...a) => ({
        run: async () => db.prepare(sql).run(...a),
        first: async () => db.prepare(sql).get(...a) ?? null,
        all: async () => ({ results: db.prepare(sql).all(...a) }),
      }),
    }),
  };
}
const env = () => ({ DB: d1(), TRACE_KEYS: 'chat:ck, inference:ik', ADMIN_KEY: 'adm' });
beforeEach(resetLimits);

const trace = (code, computer = 'browser', extra = {}) => ({
  route: '/api/ask', kind: 'unexpected', why: `${code}: no link came out`, actual: `computer=${computer} steps=8/8 published=0`, ...extra,
});
const ago = (days) => new Date(Date.now() - days * 86400000);
const add = (e, input, daysAgo = 0, app = 'chat') => record(e, app, validate(input).event, ago(daysAgo));
const read = async (e, query = '') => (await worker.fetch(new Request(`https://t/api/events${query}`, { headers: { authorization: 'Bearer adm' } }), e)).json();

test('the code is what stands before the colon, for build codes only', () => {
  expect(codeOf('build.no_link: publish failed')).toBe('build.no_link');
  expect(codeOf('build.out_of_steps:')).toBe('build.out_of_steps');
  expect(codeOf('build.something_new: x: y')).toBe('build.something_new');
  expect(codeOf('build.no_link without a colon')).toBe(null);
  expect(codeOf('build failed: why')).toBe(null);
  expect(codeOf('Wolf 502: bad gateway')).toBe(null);
  expect(codeOf(null)).toBe(null);
});

test('the computer type is read from actual, with the fixed vocabulary only', () => {
  expect(computerOf('computer=browser steps=8/8 published=0')).toBe('browser');
  expect(computerOf('computer=fleet')).toBe('fleet');
  expect(computerOf('steps=1/8 computer=none')).toBe('none');
  expect(computerOf('computer=laptop')).toBe('unknown');
  expect(computerOf(null)).toBe('unknown');
});

test('every code of the contract is accepted as the API is today', () => {
  for (const code of ['build.no_link', 'build.out_of_steps', 'build.offline_system', 'build.claimed_success', 'build.missing_file']) {
    const { event, error } = validate(trace(code, 'none'));
    expect(error).toBeUndefined();
    expect(codeOf(event.why)).toBe(code);
    expect(event.actual).toBe('computer=none steps=8/8 published=0');
  }
});

test('groupBuilds adds counts per code and computer and sorts the worst first', () => {
  const out = groupBuilds([
    { why: 'build.no_link: a', actual: 'computer=browser steps=2/8', count: 2, previous: 1, last: '2026-12-02T00:00:00.000Z' },
    { why: 'build.no_link: b', actual: 'computer=fleet steps=3/8', count: 1, previous: 0, last: '2026-12-03T00:00:00.000Z' },
    { why: 'build.missing_file: c', actual: 'computer=browser', count: 5, previous: 0, last: '2026-12-01T00:00:00.000Z' },
    { why: 'build.out_of_steps: gone', actual: 'computer=fleet', count: 0, previous: 4, last: '2026-11-28T00:00:00.000Z' },
    { why: 'not a build', actual: '', count: 9, previous: 9, last: '2026-12-08T00:00:00.000Z' },
  ], true);
  expect(out).toEqual({
    total: 8,
    previous: 5,
    groups: [
      { code: 'build.missing_file', count: 5, previous: 0, last: '2026-12-01T00:00:00.000Z', computers: { browser: 5 } },
      { code: 'build.no_link', count: 3, previous: 1, last: '2026-12-03T00:00:00.000Z', computers: { browser: 2, fleet: 1 } },
      { code: 'build.out_of_steps', count: 0, previous: 4, last: '2026-11-28T00:00:00.000Z', computers: {} },
    ],
  });
});

test('/api/events groups failed builds and compares with the period before', async () => {
  const e = env();
  // oldest first, as rows arrive in real life: record() merges into anything newer than a minute before "now"
  await add(e, trace('build.no_link', 'browser'), 10);
  await add(e, trace('build.offline_system', 'none'), 9);
  await add(e, trace('build.claimed_success', 'browser'), 3);
  await add(e, trace('build.no_link', 'fleet'), 2);
  await add(e, trace('build.no_link', 'browser'), 1);
  await add(e, { route: '/api/ask', kind: 'unexpected', why: 'empty answer' }, 1);
  await add(e, trace('build.no_link', 'browser', { kind: 'error' }), 1);
  const { builds } = await read(e);
  expect(builds.total).toBe(3);
  expect(builds.previous).toBe(2);
  expect(builds.groups.map((g) => [g.code, g.count, g.previous])).toEqual([
    ['build.no_link', 2, 1],
    ['build.claimed_success', 1, 0],
    ['build.offline_system', 0, 1],
  ]);
  expect(builds.groups[0].computers).toEqual({ browser: 1, fleet: 1 });
  expect(Date.now() - Date.parse(builds.groups[0].last)).toBeLessThan(1.1 * 86400000);
});

test('repeats inside a minute count as repeats', async () => {
  const e = env();
  const now = new Date();
  for (let i = 0; i < 3; i++) await record(e, 'chat', validate(trace('build.no_link')).event, now);
  expect((await read(e)).builds.total).toBe(3);
});

test('there is no trend when the period before is past the 14 days kept', async () => {
  const e = env();
  await add(e, trace('build.no_link'), 10);
  await add(e, trace('build.no_link'), 0.5);
  for (const days of [8, 14]) {
    const { builds } = await read(e, `?days=${days}`);
    expect(builds.previous).toBe(null);
    expect(builds.groups[0].previous).toBe(null);
    expect(builds.groups[0].count).toBe(days === 14 ? 2 : 1);
  }
  expect((await read(e, '?days=7')).builds.previous).toBe(1);
  expect((await read(e, '?days=1')).builds.previous).toBe(0);
});

test('failed builds follow the app filter, not the kind filter', async () => {
  const e = env();
  await add(e, trace('build.no_link'), 0, 'chat');
  await add(e, trace('build.missing_file'), 0, 'inference');
  const chat = await read(e, '?app=chat&kind=error');
  expect(chat.events).toEqual([]);
  expect(chat.builds.groups.map((g) => g.code)).toEqual(['build.no_link']);
  expect((await read(e)).builds.total).toBe(2);
});

test('failed builds are admin only', async () => {
  const e = env();
  await add(e, trace('build.no_link'));
  for (const headers of [{}, { authorization: 'Bearer ck' }, { authorization: 'Bearer wrong' }]) {
    const r = await worker.fetch(new Request('https://t/api/events', { headers }), e);
    expect(r.status).toBe(404);
    expect(await r.text()).not.toContain('build.');
  }
});

test('reading failed builds writes nothing', async () => {
  const e = env();
  await add(e, trace('build.no_link'));
  const changes = () => e.DB.raw.prepare('SELECT total_changes() AS c').get().c;
  const before = changes();
  await read(e);
  expect(changes()).toBe(before);
});

test('one minute, one reason, two computer types: each keeps its own row', async () => {
  const e = env();
  const now = new Date();
  for (const input of [
    trace('build.no_link', 'browser'),
    trace('build.no_link', 'fleet'),
    trace('build.no_link', 'browser', { actual: 'computer=browser steps=3/8 published=0' }),
  ]) await record(e, 'chat', validate(input).event, now);
  expect(e.DB.raw.prepare('SELECT n FROM traces ORDER BY id').all()).toEqual([{ n: 2 }, { n: 1 }]);
  expect((await read(e)).builds.groups[0].computers).toEqual({ browser: 2, fleet: 1 });
});

test('other rows still merge whatever actual says', async () => {
  const e = env();
  const now = new Date();
  const other = { route: '/api/ask', kind: 'unexpected', why: 'empty answer' };
  await record(e, 'chat', validate({ ...other, actual: 'computer=browser' }).event, now);
  await record(e, 'chat', validate({ ...other, actual: 'computer=fleet' }).event, now);
  expect(e.DB.raw.prepare('SELECT n FROM traces').all()).toEqual([{ n: 2 }]);
});

// ---- the page ----
function page() {
  const table = { style: {} };
  const nodes = new Map();
  const element = (id) => {
    if (!nodes.has(id)) nodes.set(id, { style: {}, value: '', innerHTML: '', querySelector: () => table });
    return nodes.get(id);
  };
  element('days').value = '7';
  const requests = [];
  const initial = runInNewContext(PAGE.match(/<script>([\s\S]*?)<\/script>/)[1], {
    document: { getElementById: element },
    URLSearchParams,
    fetch(url) {
      const response = Promise.withResolvers();
      requests.push({ url, respond: response.resolve });
      return response.promise;
    },
  });
  return { element, initial, requests };
}
async function shown(builds) {
  const p = page();
  p.requests[0].respond({ ok: true, json: async () => ({ days: 7, totals: [], events: [], builds }) });
  await p.initial;
  return p;
}
const group = (extra) => ({ code: 'build.no_link', count: 3, previous: 1, last: '2026-12-07T09:30:00.000Z', computers: { browser: 2, fleet: 1 }, ...extra });

test('the failed builds section sits above the tabs and the rows', () => {
  const at = PAGE.indexOf('id="builds"');
  expect(at).toBeGreaterThan(-1);
  expect(at).toBeLessThan(PAGE.indexOf('class="tabs"'));
  expect(at).toBeLessThan(PAGE.indexOf('id="rows"'));
  expect(PAGE).toContain('Builds that failed');
});

test('the page shows count, last seen, computer type and trend with one request', async () => {
  const { element, requests } = await shown({ total: 3, previous: 1, groups: [group()] });
  const html = element('buildrows').innerHTML;
  expect(element('builds').hidden).toBe(false);
  for (const part of ['build.no_link', 'Publish step failed', '>3<', 'browser 2', 'fleet 1', '12-07 09:30', 'up from 1']) expect(html).toContain(part);
  expect(requests.length).toBe(1);
});

test('the trend says down, new, same or not kept', async () => {
  const trend = async (count, previous) => (await shown({ total: count, previous, groups: [group({ count, previous })] })).element('buildrows').innerHTML;
  expect(await trend(0, 4)).toContain('down from 4');
  expect(await trend(2, 0)).toContain('new');
  expect(await trend(2, 2)).toContain('same');
  expect(await trend(2, null)).toContain('not kept');
});

test('what a sender wrote is escaped, and an unknown code still shows', async () => {
  const { element } = await shown({ total: 1, previous: 0, groups: [group({ code: 'build.<img>', computers: { '<b>': 1 } })] });
  const html = element('buildrows').innerHTML;
  expect(html).toContain('build.&lt;img&gt;');
  expect(html).not.toContain('<img>');
  expect(html).not.toContain('<b>');
});

test('no failed builds is said plainly, and signed out shows no section', async () => {
  const none = await shown({ total: 0, previous: 0, groups: [] });
  expect(none.element('builds').hidden).toBe(false);
  expect(none.element('buildrows').innerHTML).toContain('No failed builds');
  const out = page();
  out.requests[0].respond({ ok: false });
  await out.initial;
  expect(out.element('builds').hidden).toBe(true);
});

test('the section is hidden on the Graph tab, which does not reload it', async () => {
  const { element, requests } = await shown({ total: 3, previous: 1, groups: [group()] });
  element('tabgraph').onclick();
  expect(element('builds').hidden).toBe(true);
  requests[1].respond({ ok: false });
  element('tabrows').onclick();
  expect(element('builds').hidden).toBe(false);
});
