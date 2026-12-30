// Error groups (docs/adr/0001).
import { afterAll, beforeEach, expect, setSystemTime, test } from 'bun:test';
import { PAGE } from '../src/page.js';
import { fingerprint, groupRows, hash16, normalise, placeOf } from '../src/groups.js';
import { REPOS, repoOf } from '../src/repos.js';
import worker, { record, resetLimits } from '../src/index.js';
import { d1 } from './d1.js';

const get = (env, path, key = 'adm') => worker.fetch(new Request(`https://t${path}`, { headers: key ? { authorization: `Bearer ${key}` } : {} }), env);
const setState = (env, body, { key = 'adm', type = 'application/json' } = {}) => worker.fetch(new Request('https://t/api/groups/state', { method: 'POST', headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), 'content-type': type }, body: JSON.stringify(body) }), env);
const NOW = new Date('2026-12-24T12:00:00Z');
const ago = (hours) => new Date(NOW.getTime() - hours * 3600000);
const bug = { route: '/api/save', kind: 'error', why: 'TypeError: x is not a function', detail: 'save index.js:120:7' };
// Groups show the last 14 days, so these tests have a day of their own.
beforeEach(() => { setSystemTime(NOW); resetLimits(); });
afterAll(() => setSystemTime());

test('numbers, ids and durations do not make a new group; the place has no line numbers', () => {
  expect(normalise('timed out after 1532 ms for user 4821')).toBe('timed out after <time> for user <n>');
  expect(normalise('took 2.5 seconds')).toBe('took <time>');
  expect(normalise('row 3f2a9c1b7d not found')).toBe('row <id> not found');
  expect(normalise('id 3b241101-e2bb-4255-8caf-4136c566a962 gone')).toBe('id <id> gone');
  expect(normalise('a request failed with 502')).toBe('a request failed with <n>');
  expect(normalise('defaced and decade')).toBe('defaced and decade'); // words made of hex letters stay
  expect(placeOf('save index.js:120:7')).toBe('save index.js');
  expect(placeOf('save index.js:121:9')).toBe(placeOf('save index.js:120:7'));
  expect(placeOf(undefined)).toBe('');
  const a = fingerprint({ app: 'chat', ...bug, why: 'Timeout after 1200 ms for 17 rows' });
  const b = fingerprint({ app: 'chat', ...bug, why: 'Timeout after 90 ms for 4 rows', detail: 'save index.js:999:1' });
  expect(a.id).toBe(b.id);
});

test('app, route, kind, why and place each make a different group', () => {
  const base = fingerprint({ app: 'chat', ...bug }).id;
  for (const change of [{ app: 'learn' }, { route: '/api/other' }, { kind: 'slow' }, { why: 'RangeError: bad' }, { detail: 'load other.js:3:1' }]) {
    expect(fingerprint({ app: 'chat', ...bug, ...change }).id).not.toBe(base);
  }
});

test('a group id never changes: this one is pinned', () => {
  // If this fails, ids already handed to other jobs and saved in decisions would no longer match: change the rule only with a plan for them.
  expect(fingerprint({ app: 'chat', ...bug }).id).toBe('39a359ca375e9035');
  expect(hash16('flisk')).toBe('459f0fa89d4d08c9');
  expect(hash16('flisk')).toMatch(/^[0-9a-f]{16}$/);
  expect(hash16('flisk')).toBe(hash16('flisk'));
  expect(hash16('flisk')).not.toBe(hash16('flis'));
});

test('every app that sends has a repository', () => {
  for (const app of ['chat', 'inference', 'fleet', 'gardener', 'grow', 'bot', 'jobs', 'brain', 'learn', 'ship', 'platform', 'business']) expect(repoOf(app)).toMatch(/^flisk-sh\//);
  expect(REPOS.inference).toBe('flisk-sh/flisk-inference');
  expect(repoOf('nobody')).toBe(null);
  expect(repoOf('constructor')).toBe(null);
});

test('rows of one error on two commits make one group with a count and a list of commits', () => {
  const rows = [
    { app: 'chat', ...bug, sha: 'aaaaaaa', first: '2026-12-20T10:00:00Z', last: '2026-12-21T10:00:00Z', events: 3, id: 5 },
    { app: 'chat', ...bug, detail: 'save index.js:130:7', sha: 'bbbbbbb', first: '2026-12-22T10:00:00Z', last: '2026-12-23T10:00:00Z', events: 40, id: 9 },
    { app: 'chat', ...bug, why: 'RangeError: other', sha: null, first: '2026-12-23T01:00:00Z', last: '2026-12-23T02:00:00Z', events: 1, id: 10 },
  ];
  const [g, other] = groupRows(rows);
  expect(g).toMatchObject({ app: 'chat', repo: 'flisk-sh/chat', count: 43, first_seen: '2026-12-20T10:00:00Z', last_seen: '2026-12-23T10:00:00Z', state: 'open', sample_id: 9, regressed: false });
  expect(g.commits).toEqual([
    { sha: 'aaaaaaa', count: 3, first: '2026-12-20T10:00:00Z', last: '2026-12-21T10:00:00Z' },
    { sha: 'bbbbbbb', count: 40, first: '2026-12-22T10:00:00Z', last: '2026-12-23T10:00:00Z' },
  ]);
  expect(other).toMatchObject({ count: 1, commits: [{ sha: null, count: 1 }] });
});

test('a fixed group that is seen again after the mark is open again; an ignored one stays ignored', () => {
  const rows = [{ app: 'chat', ...bug, sha: null, first: '2026-12-20T10:00:00Z', last: '2026-12-23T10:00:00Z', events: 2, id: 1 }];
  const id = fingerprint({ app: 'chat', ...bug }).id;
  const was = (state, changed) => new Map([[id, { state, first_seen: '2026-12-01T00:00:00Z', changed }]]);
  expect(groupRows(rows, was('fixed', '2026-12-22T00:00:00Z'))[0]).toMatchObject({ state: 'open', regressed: true, first_seen: '2026-12-01T00:00:00Z' });
  expect(groupRows(rows, was('fixed', '2026-12-24T00:00:00Z'))[0]).toMatchObject({ state: 'fixed', regressed: false });
  expect(groupRows(rows, was('ignored', '2026-12-01T00:00:00Z'))[0].state).toBe('ignored');
  expect(groupRows(rows, was('fixing', '2026-12-01T00:00:00Z'))[0].state).toBe('fixing');
});

async function seed(env) {
  await record(env, 'chat', { ...bug, sha: 'aaaaaaa' }, ago(30));
  await record(env, 'chat', { ...bug, why: 'TypeError: x is not a function', sha: 'bbbbbbb', detail: 'save index.js:140:7' }, ago(5));
  await record(env, 'chat', { ...bug, sha: 'bbbbbbb', detail: 'save index.js:140:7' }, ago(5)); // a repeat inside a minute merges into n
  await record(env, 'learn', { route: '/lab', kind: 'slow', why: 'a request was slow' }, ago(2));
  await record(env, 'chat', { route: '/api/ask', kind: 'sampled', why: 'a normal request' }, ago(2));
}

test('GET /api/groups computes groups from the rows and leaves out sampled requests', async () => {
  const env = { DB: d1(), ADMIN_KEY: 'adm' };
  await seed(env);
  const res = await get(env, '/api/groups');
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.total).toBe(2);
  const g = body.groups[0];
  expect(g).toMatchObject({ app: 'chat', repo: 'flisk-sh/chat', kind: 'error', route: '/api/save', place: 'save index.js', count: 3, state: 'open' });
  expect(g.id).toMatch(/^[0-9a-f]{16}$/);
  expect(g.commits.map((c) => [c.sha, c.count])).toEqual([['aaaaaaa', 1], ['bbbbbbb', 2]]);
  expect(g.sample).toMatchObject({ sha: 'bbbbbbb', detail: 'save index.js:140:7' });
  expect(g.sample_id).toBeUndefined();
  expect(body.groups[1]).toMatchObject({ app: 'learn', repo: 'flisk-sh/learn', kind: 'slow' });
});

test('the groups can be filtered by app, kind and state, and a bad value is refused', async () => {
  const env = { DB: d1(), ADMIN_KEY: 'adm' };
  await seed(env);
  expect((await (await get(env, '/api/groups?app=learn')).json()).groups).toHaveLength(1);
  expect((await (await get(env, '/api/groups?kind=error')).json()).groups).toHaveLength(1);
  expect((await (await get(env, '/api/groups?state=fixed')).json()).groups).toHaveLength(0);
  expect((await get(env, '/api/groups?kind=bogus')).status).toBe(400);
  expect((await get(env, '/api/groups?state=bogus')).status).toBe(400);
});

test('groups have the same access as events: a key or a signed-in admin, otherwise 404', async () => {
  const env = { DB: d1(), ADMIN_KEY: 'adm' };
  for (const key of [null, 'wrong', '']) {
    expect((await get(env, '/api/groups', key)).status).toBe(404);
    expect((await get(env, '/api/events', key)).status).toBe(404);
  }
  expect((await get({ DB: d1() }, '/api/groups', 'anything')).status).toBe(404); // no ADMIN_KEY set: only a session can read
  expect((await setState(env, { id: '0'.repeat(16), state: 'fixed' }, { key: 'wrong' })).status).toBe(404);
});

test('a person can mark a group, and the mark shows in the list', async () => {
  const env = { DB: d1(), ADMIN_KEY: 'adm' };
  await seed(env);
  const { id } = (await (await get(env, '/api/groups')).json()).groups[0];
  expect(await (await setState(env, { id, state: 'fixing' })).json()).toEqual({ ok: true, id, state: 'fixing' });
  expect((await (await get(env, '/api/groups?state=fixing')).json()).groups.map((g) => g.id)).toEqual([id]);
  await setState(env, { id, state: 'ignored' });
  expect((await (await get(env, '/api/groups')).json()).groups[0].state).toBe('ignored');
  expect(env.DB.raw.query('SELECT COUNT(*) AS n FROM trace_groups').get().n).toBe(1);
  await setState(env, { id, state: 'open' });
  expect(env.DB.raw.query('SELECT COUNT(*) AS n FROM trace_groups').get().n).toBe(0);
});

test('a group marked fixed comes back as open when the error is seen again', async () => {
  const env = { DB: d1(), ADMIN_KEY: 'adm' };
  await record(env, 'chat', bug, new Date(Date.now() - 3 * 3600000));
  const { id } = (await (await get(env, '/api/groups')).json()).groups[0];
  await setState(env, { id, state: 'fixed' });
  expect((await (await get(env, '/api/groups')).json()).groups[0]).toMatchObject({ state: 'fixed', regressed: false });
  await record(env, 'chat', bug, new Date(Date.now() + 1000));
  expect((await (await get(env, '/api/groups')).json()).groups[0]).toMatchObject({ state: 'open', regressed: true });
});

test('a mark needs JSON, a group id, a known state and a group that exists', async () => {
  const env = { DB: d1(), ADMIN_KEY: 'adm' };
  await seed(env);
  const { id } = (await (await get(env, '/api/groups')).json()).groups[0];
  expect((await setState(env, { id, state: 'fixed' }, { type: 'text/plain' })).status).toBe(415);
  expect((await setState(env, { id: 'nope', state: 'fixed' })).status).toBe(400);
  expect((await setState(env, { id, state: 'broken' })).status).toBe(400);
  expect((await setState(env, { id: 'f'.repeat(16), state: 'fixed' })).status).toBe(404);
  expect(env.DB.raw.query('SELECT COUNT(*) AS n FROM trace_groups').get().n).toBe(0);
});

test('reading still works where the trace_groups table has not been made yet', async () => {
  const env = { DB: d1(), ADMIN_KEY: 'adm' };
  await seed(env);
  env.DB.raw.exec('DROP TABLE trace_groups');
  expect((await get(env, '/api/groups')).status).toBe(200);
  const { id } = (await (await get(env, '/api/groups')).json()).groups[0];
  expect((await setState(env, { id, state: 'fixed' })).status).toBe(503);
});

test('a group can be marked on the page', () => {
  expect(PAGE).toContain("fetch('/api/groups/state'");
});

test('a course step that failed goes to the repository of the product, not to Learn', () => {
  const row = (app, why) => ({ app, route: '/labs/72-salon-build', kind: 'unexpected', why, detail: null, sha: 'a1b2c3d', first: '2026-12-24T16:09:55.543Z', last: '2026-12-24T16:09:55.543Z', events: 1, id: 1 });
  const repo = (app, why) => groupRows([row(app, why)])[0].repo;
  expect(repo('learn', 'Translate: step translate failed, a learner says')).toBe('flisk-sh/translate');
  expect(repo('learn', 'Still Supported: step versions failed, exit 1')).toBe('flisk-sh/eol-check');
  expect(repo('learn', 'Build Me an App: step tool failed, exit 1')).toBe('flisk-sh/flisk-cli');
  for (const why of ['TypeError: x is not a function', 'No Such Product: step tool failed, exit 1', 'constructor: step x failed', 'Translate: something else']) expect(repo('learn', why)).toBe('flisk-sh/learn');
  expect(repo('chat', 'Translate: step translate failed')).toBe('flisk-sh/chat'); // only Learn speaks for another product
});

test('kind=sampled answers with the sampled rows and only those, each with its latest words', async () => {
  const e = { DB: d1(), ADMIN_KEY: 'adm' };
  await record(e, 'analytics', { route: '/usage/games.flisk.si/phone', kind: 'sampled', why: 'home page clicks', actual: 'days=7 | clicks=12' }, ago(30));
  await record(e, 'analytics', { route: '/usage/games.flisk.si/phone', kind: 'sampled', why: 'home page clicks', actual: 'days=7 | clicks=15' }, ago(2));
  await record(e, 'chat', { route: '/api/ask', kind: 'error', why: 'boom' }, ago(2));
  const res = await (await get(e, '/api/groups?kind=sampled&app=analytics')).json();
  expect(res.groups.map((g) => [g.route, g.sample.actual])).toEqual([['/usage/games.flisk.si/phone', 'days=7 | clicks=15']]);
});
