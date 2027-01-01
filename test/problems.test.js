// One line for each cause, what needs a repair first, and what Gel does about it (docs/adr/0002).
import { expect, test } from 'bun:test';
import { addCauses, addRepairs } from '../src/causes.js';
import { addFixes, fixesOf, readGel } from '../src/gel.js';
import { fingerprint, groupRows } from '../src/groups.js';
import { limitOf } from '../src/limits.js';
import { problemsOf } from '../src/problems.js';
import worker, { record } from '../src/index.js';
import { d1 } from './d1.js';

const NOW = Date.parse('2026-12-27T12:00:00Z');
const ago = (h) => new Date(NOW - h * 3600_000).toISOString();
const row = (app, why, extra = {}) => ({ app, route: '/api', kind: 'error', why, detail: null, sha: null, first: ago(2), last: ago(1), events: 1, recent: 1, id: 1, ...extra });
const groupsOf = (...rows) => addCauses(groupRows(rows));
const STORAGE = 'Exceeded allowed rows read or written in Durable Objects free tier.';
const EMPTY = 'failed: The free AI is busy right now. Try again in a minute, or keep going free with your own OpenRouter account.';

test('one outage in many apps is one problem, whatever each app writes in front of it', () => {
  const list = problemsOf(groupsOf(row('learn', `[badges] list: Error: ${STORAGE}`, { events: 9 }), row('voto', `voto clock failed, the tick runs without it: ${STORAGE}`), row('platform', STORAGE), row('chat', 'TypeError: x is not a function')), NOW);
  expect(list).toHaveLength(2);
  expect(list[0]).toMatchObject({ section: 'broken', apps: ['chat'], cause: null });
  expect(list[1]).toMatchObject({ id: 'storage-limit', section: 'limits', apps: ['learn', 'platform', 'voto'], count: 11 });
});

test('the whole account running out of Durable Objects requests is one limit in every app\'s words', () => {
  const DO = 'Exceeded allowed volume of requests in Durable Objects free tier.';
  expect(limitOf({ kind: 'error', why: DO })).toBe('durable-requests');
  expect(limitOf({ kind: 'error', why: `share: not counted: ${DO}` })).toBe('durable-requests');
  expect(limitOf({ kind: 'error', why: `voto clock failed, the tick runs without it: ${DO}` })).toBe('durable-requests');
  const list = problemsOf(groupsOf(
    row('search', `share: not counted: ${DO}`, { events: 266 }),
    row('translate', `share: not counted: ${DO}`, { events: 2 }),
    row('learn', `[certificate] step: Error: storage call step: ${DO}`, { events: 10 }),
    row('login', 'user_not_saved'),
  ), NOW);
  expect(list).toHaveLength(2);
  expect(list.find((p) => p.cause?.id === 'durable-requests')).toMatchObject({
    section: 'limits', sign: 'limit', apps: ['learn', 'search', 'translate'], count: 278,
  });
  expect(list.find((p) => p.cause?.id === 'durable-requests').groups.every((g) => g.impact === 'limit')).toBe(true);
  expect(list.find((p) => p.apps.includes('login'))).toMatchObject({ section: 'broken' });
});

test('a sentence seen in three apps is one cause; in two apps, or when it says nothing, it is not', () => {
  const same = (apps, why) => groupsOf(...apps.map((a) => row(a, why))).map((g) => g.cause?.type ?? null);
  expect(same(['chat', 'learn', 'voto'], 'Error: Network connection lost.')).toEqual(['shared', 'shared', 'shared']);
  expect(same(['chat', 'learn'], 'Error: Network connection lost.')).toEqual([null, null]);
  expect(same(['chat', 'learn', 'voto'], 'a request failed with 500')).toEqual([null, null, null]);
  expect(same(['login', 'account', 'chat'], 'an error (the text is not kept for login)')).toEqual([null, null, null]);
});

test('a limit never hides a bug', () => {
  const failed = (detail) => limitOf({ kind: 'error', why: 'every free model failed', detail });
  expect(limitOf({ kind: 'error', why: EMPTY })).toBe('free-ai');
  // Translate at its share of the day, and Cloudflare at the whole account's.
  expect(limitOf({ kind: 'error', why: "translate: @cf/mistralai/mistral-small-3.1-24b-instruct failed: this site's share of the daily free allocation is used up" })).toBe('free-ai');
  expect(limitOf({ kind: 'error', why: 'AiError: 4006: you have used up your daily free allocation of 10,000 neurons' })).toBe('free-ai');
  expect(failed('wolf skipped: resting 2 more min after a limit; openrouter: every free model is resting after a failure')).toBe('free-ai');
  expect(failed('wolf: The model answered with an error (HTTP 413): body too large; openrouter: every free model is resting')).toBe(null);
  expect(failed('pollinations: Your pollinations API key was refused: Prompt too long')).toBe(null);
  expect(failed(`wolf: busy; ${'x: busy; '.repeat(30)}`.slice(0, 200))).toBe(null); // cut: the rest is not known
  expect(failed(null)).toBe(null);
  expect(limitOf({ kind: 'rerouted', why: 'wolf: The model provider had a problem (HTTP 503): the free models are busy; try again in a minute' })).toBe('free-ai');
  expect(limitOf({ kind: 'error', why: 'the queue is busy' })).toBe(null); // only a reroute is read this way
  const busy = 'wolf skipped: resting';
  const [mixed] = groupsOf(row('chat', 'every free model failed', { detail: busy }), row('chat', 'every free model failed', { detail: `${busy}` }));
  expect(mixed).toMatchObject({ impact: 'limit', count: 2 });
  expect(mixed.limit).toBeUndefined();
});

test('the statuses that the text of a group leaves out are counted', () => {
  const [g] = groupsOf(row('inference', 'a model call failed with 503', { events: 120 }), row('inference', 'a model call failed with 500', { events: 19 }));
  expect(g).toMatchObject({ why: 'a model call failed with <n>', statuses: { 503: 120, 500: 19 }, last_24h: 2, impact: 'failed' });
});

const bug = row('chat', 'TypeError: x is not a function');
const { id } = fingerprint(bug);
const PR = 'https://github.com/flisk-sh/chat/pull/7';
const withGel = (entry, r = bug) => problemsOf(addFixes(groupsOf(r), fixesOf({ groups: { [id]: entry } })), NOW)[0];

test("Gel's word decides the section, and a person's mark wins", () => {
  expect(withGel({ status: 'open' }).section).toBe('broken');
  for (const status of ['fixing', 'reverting']) expect(withGel({ status, pr: PR })).toMatchObject({ section: 'fixing', sign: 'repairing', pr: PR, groups: [{ fix: { status, pr: PR } }] });
  expect(withGel({ status: 'checking', pr: PR, mergedAt: ago(0.5) })).toMatchObject({ section: 'fixed', sign: 'watching', pr: PR });
  expect(withGel({ status: 'looked', verdict: 'outside' })).toMatchObject({ section: 'limits', sign: 'limit' });
  expect(withGel({ status: 'looked', verdict: 'needs-owner' })).toMatchObject({ section: 'broken', sign: 'owner' });
  expect(withGel({ status: 'done', how: 'stopped after a merge', doneAt: ago(0.5) })).toMatchObject({ section: 'quiet', sign: 'stopped', pr: null }); // silent is not fixed
  expect(withGel({ status: 'done', how: 'fixed', pr: PR, doneAt: ago(0.5) })).toMatchObject({ section: 'fixed', sign: 'fixed', pr: PR, came_back: false });
  const marked = addFixes(addCauses(groupRows([bug], new Map([[id, { state: 'ignored', first_seen: ago(2), changed: ago(1) }]]))), fixesOf({ groups: { [id]: { status: 'open' } } }));
  expect(problemsOf(marked, NOW)[0]).toMatchObject({ section: 'quiet', sign: 'aside' });
  const byHand = (fix) => problemsOf(addFixes(addCauses(groupRows([bug], new Map([[id, { state: 'fixed', first_seen: ago(2), changed: ago(0) }]]))), fixesOf({ groups: { [id]: fix } })), NOW)[0];
  for (const fix of [{ status: 'open', again: PR }, { status: 'fixing', pr: PR }]) expect(byHand(fix)).toMatchObject({ sign: 'fixed', pr: null, groups: [{ pr: null }] }); // not credited
  expect(byHand({ status: 'checking', pr: PR, mergedAt: ago(0.5) })).toMatchObject({ sign: 'fixed', pr: PR });
  const again = addFixes(addCauses(groupRows([bug], new Map([[id, { state: 'fixing', first_seen: ago(2), changed: ago(1) }]]))), fixesOf({ groups: { [id]: { status: 'checking', pr: PR, mergedAt: ago(0.5) } } }));
  expect(problemsOf(again, NOW)[0]).toMatchObject({ section: 'fixing', sign: 'repairing' });
  expect(withGel({ status: 'checking', pr: PR, lookedAt: ago(9), mergedAt: ago(0.5) }).sign).toBe('watching'); // an older time beside the merge says nothing
});

test('an error seen after its fix came back', () => {
  expect(withGel({ status: 'done', how: 'fixed', doneAt: ago(5) })).toMatchObject({ section: 'broken', sign: 'back', came_back: true });
  expect(withGel({ status: 'checking', pr: PR, mergedAt: ago(5) })).toMatchObject({ section: 'broken', sign: 'back' });
  expect(withGel({ status: 'checking', pr: PR, mergedAt: ago(1.5) })).toMatchObject({ section: 'fixed' }); // the new version was not live yet
  expect(withGel({ status: 'looked', verdict: 'repaired', lookedAt: ago(5) })).toMatchObject({ section: 'broken', came_back: true });
  expect(withGel({ status: 'open', again: PR })).toMatchObject({ section: 'broken', came_back: true, groups: [{ fix: { pr: PR } }] });
});

test('a new repair of an error that came back is a repair, not a failure', () => {
  const again = 'https://github.com/flisk-sh/chat/pull/6';
  expect(withGel({ status: 'fixing', pr: PR, again })).toMatchObject({ section: 'fixing', came_back: false, groups: [{ fix: { pr: PR } }] });
  expect(withGel({ status: 'done', how: 'fixed', pr: PR, again, doneAt: ago(0.5) })).toMatchObject({ section: 'fixed', came_back: false });
});

test('a group that Gel found to be another one stands under that one', () => {
  const other = row('learn', 'RangeError: too many labs');
  const as = fingerprint(other).id;
  const [p, ...rest] = problemsOf(addFixes(groupsOf(bug, other), fixesOf({ groups: { [id]: { status: 'looked', verdict: 'same', as } } })), NOW);
  expect(rest).toEqual([]);
  expect(p).toMatchObject({ id: as, apps: ['chat', 'learn'], groups: [{ id: as }, { id }] });
  const repairing = fixesOf({ groups: { [id]: { status: 'looked', verdict: 'same', as }, [as]: { status: 'fixing', pr: PR } } });
  expect(problemsOf(addFixes(groupsOf(bug, other), repairing), NOW)).toMatchObject([{ id: as, section: 'fixing' }]);
});

test('what stopped a day ago is quiet, a course report stays for three days, and new means new', () => {
  const old = { first: ago(40), last: ago(30), recent: 0 };
  expect(problemsOf(groupsOf(row('chat', 'gone', old)), NOW)[0]).toMatchObject({ section: 'quiet', is_new: false });
  expect(problemsOf(groupsOf(row('learn', 'Translate: step x failed, a learner says', { ...old, kind: 'unexpected' })), NOW)[0].section).toBe('broken');
  expect(problemsOf(groupsOf(row('chat', 'crash', { ...old, source: 'cloudflare' })), NOW)[0].section).toBe('broken'); // its time is the start of a look
  expect(problemsOf(groupsOf(bug), NOW)[0].is_new).toBe(true);
});

test("Gel's file is data: a value with another shape is left out, and a file that cannot be read changes nothing", async () => {
  const fixes = fixesOf({ groups: { nope: { status: 'open' }, [id]: { status: 'done', pr: 'javascript:alert(1)', how: '<b>', doneAt: 'soon' }, ['f'.repeat(16)]: { status: 'exploded' }, ['e'.repeat(16)]: null } });
  expect([...fixes]).toEqual([[id, { status: 'done', pr: null, how: null, again: false, verdict: null, as: null, at: null }]]);
  const env = { GEL_LIST: 'https://list.example/x.json' }, log = () => {};
  expect(await readGel({})).toMatchObject({ state: 'off' });
  for (const fetcher of [async () => { throw new Error('down'); }, async () => new Response('no', { status: 500 }), async () => new Response('<html>')]) {
    expect(await readGel(env, { fetcher, log })).toMatchObject({ state: 'failed', fixes: new Map() });
  }
  expect(await readGel(env, { fetcher: async () => Response.json({ at: ago(1), groups: {} }) })).toMatchObject({ state: 'read', at: ago(1) });
});

test('a limit whose cause was removed is fixed, until it runs out again', () => {
  const since = Date.parse('2026-12-27T01:00:00Z');
  const at = (last, now) => problemsOf(addRepairs(groupsOf(row('voto', STORAGE, { last })), now), now)[0];
  const before = '2026-12-27T00:33:00.000Z';
  expect(at(before, since + 5 * 3600_000)).toMatchObject({ section: 'fixed', sign: 'watching', pr: 'https://github.com/flisk-sh/gel/pull/731' });
  expect(at(before, since + 30 * 3600_000)).toMatchObject({ section: 'fixed', sign: 'fixed' });
  expect(at('2026-12-28T01:00:00.000Z', since + 25 * 3600_000)).toMatchObject({ section: 'limits', sign: 'back' });
  expect(addRepairs(groupsOf(bug), NOW)[0].fix).toBeUndefined();
});

test('each row says how its error stands now, newest first', async () => {
  const env = { DB: d1(), ADMIN_KEY: 'adm' };
  const hoursAgo = (h) => new Date(Date.now() - h * 3600_000);
  await record(env, 'chat', { route: '/api', kind: 'error', why: 'TypeError: x is not a function' }, hoursAgo(1));
  await record(env, 'chat', { route: '/api', kind: 'slow', why: 'answered in 74 s' }, hoursAgo(50)); // written later, happened earlier
  await record(env, 'chat', { route: '/api', kind: 'sampled', why: 'a normal request' }, hoursAgo(60));
  const body = await (await worker.fetch(new Request('https://t/api/events', { headers: { authorization: 'Bearer adm' } }), env)).json();
  expect(body.events.map((e) => [e.kind, e.now])).toEqual([['error', { sign: 'open', pr: null }], ['slow', { sign: 'answered', pr: null }], ['sampled', null]]);
});

test('GET /api/problems: the same sign-in as the rest, more than 100 groups, and an app keeps the cause it shares', async () => {
  const env = { DB: d1(), ADMIN_KEY: 'adm' };
  const get = (path, key = 'adm') => worker.fetch(new Request(`https://t${path}`, { headers: { authorization: `Bearer ${key}` } }), env);
  const word = (i) => String.fromCharCode(97 + (i % 26), 97 + Math.floor(i / 26));
  for (let i = 0; i < 120; i++) await record(env, 'chat', { route: '/api', kind: 'error', why: `bug ${word(i)}` });
  for (const app of ['chat', 'learn', 'voto']) await record(env, app, { route: '/api', kind: 'error', why: 'Error: Network connection lost.' });
  expect((await get('/api/problems', 'wrong')).status).toBe(404);
  const all = await (await get('/api/problems')).json();
  expect(all).toMatchObject({ days: 14, apps: ['chat', 'learn', 'voto'], gel: { state: 'off' } });
  expect(all.problems).toHaveLength(121);
  expect(all.problems.every((p) => p.groups.every((g) => g.sample?.why && g.last_24h === 1))).toBe(true);
  const learn = await (await get('/api/problems?app=learn')).json();
  expect(learn.problems).toMatchObject([{ cause: { type: 'shared' }, apps: ['learn'] }]);
  expect((await (await get('/api/groups?app=learn')).json()).groups).toMatchObject([{ cause: { type: 'shared' } }]);
  const { groups } = await (await get('/api/groups?kind=error')).json();
  expect(groups).toHaveLength(100);
  expect(groups[0]).toMatchObject({ state: 'open', regressed: false, impact: 'failed', fix: null });
});
