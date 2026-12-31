// Errors that Cloudflare keeps (flisk-sh/connectors ADR 0152). The answers have the shape that Cloudflare documents; no text in them is real.
import { expect, test } from 'bun:test';
import { messageOf, readCloudflare, routeOf, rowsOf } from '../src/cloudflare.js';
import { repoOf } from '../src/repos.js';
import worker, { loadGroups, record, scrub } from '../src/index.js';
import { d1 } from './d1.js';

const NOW = Date.parse('2026-12-24T21:00:00Z');
const F = ['$metadata.service', '$metadata.trigger', '$metadata.type', '$metadata.error'];
const agg = (service, trigger, type, error, count) => ({ count, value: count, groups: F.map((key, i) => ({ key, value: [service, trigger, type, error][i] })) });
const answer = (...aggregates) => ({ success: true, result: { calculations: [{ alias: 'count', aggregates }] } });
const crash = [agg('flisk-ranker', 'POST /api/submit', 'cf-worker', "Cannot read properties of null (reading 'name')", 20), agg('flisk-ranker', 'POST /api/submit', 'cf-worker-event', 'POST https://ranker.flisk.si/api/submit', 20)];
const env = () => ({ DB: d1(), CF_LOGS_TOKEN: 'cf-secret', CF_ACCOUNT_ID: 'acc' });
const cloudflare = (body, status = 200) => { const f = async (url, init) => { f.calls.push([url, init]); return Response.json(body, { status }); }; f.calls = []; return f; };
const quiet = () => {};
const rows = (e) => e.DB.raw.query('SELECT app, route, kind, why, n, source, last FROM traces ORDER BY id').all();

test('a crash that Cloudflare logs twice is one row, in the right repository', () => {
  expect(rowsOf(answer(...crash))).toEqual([{ app: 'ranker', route: '/api/submit', why: "Cannot read properties of null (reading 'name')", count: 20 }]);
  expect(repoOf('ranker')).toBe('flisk-sh/ranker');
  expect(repoOf('app-builder-mcp')).toBe('flisk-sh/flisk-cli');
  // Alone, the failed request counts; and an object instead of a list is the other documented shape.
  const one = { count: 6, groups: Object.fromEntries(F.map((k, i) => [k, ['flisk-chat', 'POST /api/run', 'cf-worker-event', 'POST https://chat.flisk.si/api/run'][i]])) };
  expect(rowsOf(answer(one))).toEqual([{ app: 'chat', route: '/api/run', why: 'a request failed, and nothing was logged about it', count: 6 }]);
});

test("nothing about the apps that other people deployed on Ship gets in", () => {
  expect(rowsOf(answer(agg('flisk-ship', 'GET /AK', 'cf-worker-event', 'GET https://someone.app.flisk.si/AK', 46), agg('flisk-ship', 'GET /', 'cf-worker', 'their error', 3)))).toEqual([]);
});

test('no name, address or email is kept, and sign-in keeps only the kind of error', () => {
  expect(['GET /ana/private-project', 'POST /api/submit?q=secret', 'GET /api/users-of-ana-2', 'GET /', '* * * * *', undefined].map(routeOf)).toEqual(['/page', '/api/submit', '/api', '/', '/scheduled', '/scheduled']);
  expect(messageOf('chat', 'failed for ana@example.com at https://x.com/ana?t=1\n  at secret')).toBe('failed for <email> at <address>');
  expect(messageOf('chat', `no plan for "a salon for Ana" in 'my secret shop' or \`two words\`, can't go on, won't (reading 'name')`)).toBe("no plan for <text> in <text> or <text>, can't go on, won't (reading 'name')");
  expect(messageOf('chat', 'Unexpected token in "a text that never ends')).toBe('Unexpected token in <text>');
  const start = performance.now();
  expect(messageOf('chat', 'a'.repeat(200_000))).toHaveLength(200);
  expect(performance.now() - start).toBeLessThan(500); // a long line without an end took seconds
  expect(messageOf('login', 'TypeError: ana typed this')).toBe('TypeError (the text is not kept for login)');
  // Login's own word for what failed is kept, and nothing after it.
  expect(messageOf('login', 'site_not_on_list https://ana.example')).toBe('site_not_on_list');
  expect(messageOf('login', 'user_not_saved TypeError: ana')).toBe('user_not_saved');
  expect(messageOf('login', 'ana_typed_this')).toBe('an error (the text is not kept for login)');
  expect(messageOf('account', 'user_not_saved ana')).toBe('an error (the text is not kept for account)');
});

test('it asks once an hour, with the time since the last look, and only for errors', async () => {
  const e = env(), f = cloudflare(answer(...crash));
  expect(await readCloudflare(e, { scrub, now: NOW, fetcher: f, log: quiet })).toMatchObject({ state: 'read', added: 1 });
  expect((await readCloudflare(e, { scrub, now: NOW + 50 * 60_000, fetcher: f, log: quiet })).state).toBe('fresh');
  await readCloudflare(e, { scrub, now: NOW + 61 * 60_000, fetcher: f, log: quiet });
  expect(f.calls).toHaveLength(2);
  const [a, b] = f.calls.map(([, init]) => JSON.parse(init.body));
  expect(b.timeframe.from).toBe(a.timeframe.to); // no gap and no overlap
  expect(a.parameters.filters).toEqual([{ key: '$metadata.level', operation: 'eq', type: 'string', value: 'error' }]);
  expect(f.calls[0][0]).toBe('https://api.cloudflare.com/client/v4/accounts/acc/workers/observability/telemetry/query');
  expect(rows(e)[0]).toMatchObject({ app: 'ranker', n: 20, source: 'cloudflare' });
});

test('a failure loses no time, is not repeated at once, and never breaks the page', async () => {
  const e = env(), lines = [];
  for (const bad of [cloudflare({}, 403), cloudflare({ success: true, result: {} }), async () => { throw new Error('down'); }]) {
    e.DB.raw.run('DELETE FROM trace_sources');
    expect((await readCloudflare(e, { scrub, now: NOW, fetcher: bad, log: (...l) => lines.push(l.join(' ')) })).state).toBe('failed');
  }
  const f = cloudflare(answer(...crash));
  expect((await readCloudflare(e, { scrub, now: NOW + 60_000, fetcher: f, log: quiet })).state).toBe('failed');
  expect(f.calls).toHaveLength(0);
  expect((await readCloudflare(e, { scrub, now: NOW + 11 * 60_000, fetcher: f, log: quiet })).state).toBe('read');
  expect(JSON.parse(f.calls[0][1].body).timeframe.from).toBe(NOW - 5 * 60_000 - 24 * 3600_000); // still from where it stopped
  expect(lines.join()).not.toContain('cf-secret');
  expect((await readCloudflare({ DB: d1() }, { scrub, now: NOW })).state).toBe('off');
});

test('a day with many errors takes no more queries than a quiet one, and a failed look leaves no rows behind', async () => {
  const many = answer(...Array.from({ length: 150 }, (_, i) => agg(`own-app-${i}`, 'POST /api/run', 'cf-worker', `it's "broken"`, i + 1)));
  const count = (e) => { let n = 0; const { prepare } = e.DB; e.DB.prepare = (sql) => { n++; return prepare(sql); }; return () => n; };
  const e = env(), queries = count(e);
  expect(await readCloudflare(e, { scrub, now: NOW, fetcher: cloudflare(many), log: quiet })).toMatchObject({ state: 'read', added: 150 });
  expect(queries()).toBeLessThan(10); // 50 in a request on D1's free plan, and the groups need some too
  expect(rows(e)[149]).toMatchObject({ app: 'own-app-149', route: '/api/run', why: "it's <text>", n: 150, source: 'cloudflare' });

  const broken = env(), { prepare } = broken.DB;
  broken.DB.prepare = (sql) => { if (sql.startsWith('INSERT INTO traces ')) throw new Error('down'); return prepare(sql); };
  expect((await readCloudflare(broken, { scrub, now: NOW, fetcher: cloudflare(many), log: quiet })).state).toBe('failed');
  expect(rows(broken)).toEqual([]);
});

test('two readers at once ask Cloudflare once', async () => {
  const e = env(), f = cloudflare(answer(...crash));
  const both = await Promise.all([1, 2].map(() => readCloudflare(e, { scrub, now: NOW, fetcher: f, log: quiet })));
  expect(both.map((r) => r.state).sort()).toEqual(['fresh', 'read']);
  expect(rows(e)).toHaveLength(1);
});

test("an error the app sent itself is not counted twice, but a stopped Worker is news", async () => {
  const e = env();
  await record(e, 'chat', { route: '/api/run', kind: 'error', why: 'TypeError: x is not a function' }, new Date(NOW - 3600_000));
  await readCloudflare(e, { scrub, now: NOW, log: quiet, fetcher: cloudflare(answer(agg('flisk-chat', 'POST /api/run', 'cf-worker', 'Something broke', 5), agg('flisk-chat', 'POST /api/run', 'cf-worker', 'Worker exceeded CPU time limit.', 4))) });
  expect(rows(e).filter((r) => r.source)).toMatchObject([{ why: 'Worker exceeded CPU time limit.', n: 4 }]);
  const groups = await loadGroups(e, { now: NOW });
  expect(groups.map((g) => [g.why, g.source])).toEqual([['Worker exceeded CPU time limit.', 'cloudflare'], ['TypeError: x is not a function', null]]);
});

test('an app that knows only "a request failed with 500" does not hide what Cloudflare knows', async () => {
  const e = env();
  await record(e, 'learn', { route: '/api/certificate', kind: 'error', why: 'a request failed with 500' }, new Date(NOW - 3600_000));
  await readCloudflare(e, { scrub, now: NOW, log: quiet, fetcher: cloudflare(answer(agg('flisk-learn', 'GET /api/certificate', 'cf-worker', 'Error: the certificate has no name', 5))) });
  expect(rows(e).filter((r) => r.source)).toMatchObject([{ why: 'Error: the certificate has no name', n: 5 }]);
  const quietApp = env(); // Cloudflare knows no more than the app: nothing is added
  await record(quietApp, 'learn', { route: '/api/certificate', kind: 'error', why: 'a request failed with 500' }, new Date(NOW - 3600_000));
  await readCloudflare(quietApp, { scrub, now: NOW, log: quiet, fetcher: cloudflare(answer(agg('flisk-learn', 'GET /api/certificate', 'cf-worker-event', '', 5))) });
  expect(rows(quietApp).filter((r) => r.source)).toEqual([]);
});

test('a line of a stack is not taken for the message', () => {
  expect(messageOf('inference', '    at async worker.js:991:18\nError: no model answered')).toBe('Error: no model answered');
  expect(messageOf('inference', 'at async worker.js:991:18')).toBe('at async worker.js:991:18'); // nothing better is known
});

test('the answer of /api/groups says how the look at Cloudflare went', async () => {
  const res = await worker.fetch(new Request('https://t/api/groups', { headers: { authorization: 'Bearer adm' } }), { DB: d1(), ADMIN_KEY: 'adm' });
  expect(await res.json()).toMatchObject({ cloudflare: { state: 'off' }, groups: [] });
});

test('a route of a versioned API is named, without anything a person typed', () => {
  expect(['GET /api/v1/stars?repo=a/b', 'GET /api/v1/trends/products', 'GET /api/v1', 'GET /api/v1/Ana-2', 'GET /api/v1/42', 'GET /ana/v1/secret', 'POST /api/run'].map(routeOf))
    .toEqual(['/api/v1/stars', '/api/v1/trends', '/api/v1', '/api/v1', '/api/v1', '/page', '/api/run']);
});
