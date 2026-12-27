// One GitHub Actions job may read the error groups (flisk-sh/connectors ADR 0150). The keys are made here and thrown away; no network.
import { beforeAll, beforeEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';
import { ISSUER, jobMayRead, resetKeys } from '../src/job-token.js';
import { d1 } from './d1.js';

const READERS = Bun.TOML.parse(readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8')).vars.READERS; // the deployed list itself
const NOW = Date.parse('2026-12-24T12:00:00Z');
const T = NOW / 1000;
const good = { iss: ISSUER, aud: 'https://traces.flisk.si', exp: T + 300, nbf: T - 5, iat: T, repository: 'flisk-sh/gel', repository_id: '1459851765', repository_owner_id: '278132201', ref: 'refs/heads/main', ref_type: 'branch', event_name: 'schedule', workflow_ref: 'flisk-sh/gel/.github/workflows/trace-watch.yml@refs/heads/main', runner_environment: 'github-hosted' };
const RSA = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
let ours; let other; let jwks;
beforeAll(async () => {
  [ours, other] = await Promise.all([crypto.subtle.generateKey(RSA, true, ['sign', 'verify']), crypto.subtle.generateKey(RSA, true, ['sign', 'verify'])]);
  jwks = { keys: [{ ...(await crypto.subtle.exportKey('jwk', ours.publicKey)), kid: 'k1' }] };
});
beforeEach(resetKeys);

const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
async function sign(claims = {}, { header = {}, pair = ours } = {}) {
  const text = `${b64({ alg: 'RS256', typ: 'JWT', kid: 'k1', ...header })}.${b64({ ...good, ...claims })}`;
  return `${text}.${Buffer.from(await crypto.subtle.sign(RSA.name, pair.privateKey, new TextEncoder().encode(text))).toString('base64url')}`;
}
function github({ down = false } = {}) {
  const f = async () => { f.calls++; if (f.down) throw new Error('down'); return Response.json(jwks); };
  f.calls = 0; f.down = down;
  return f;
}
const ask = (token, { path = '/api/groups?days=14', method = 'GET', now = NOW, fetcher = github(), env = { READERS }, lines = [] } = {}) =>
  jobMayRead(new Request(`https://traces.flisk.si${path}`, { method, headers: { authorization: `Bearer ${token}` } }), env, { now, fetcher, log: (l) => lines.push(l) });

test('Trace watch may read the groups, on its schedule and by hand', async () => {
  expect(await ask(await sign())).toBe(true);
  expect(await ask(await sign({ event_name: 'workflow_dispatch' }))).toBe(true);
});

const wrong = {
  iss: ['https://evil.example', undefined], aud: ['https://github.com/flisk-sh', ['https://traces.flisk.si'], undefined],
  repository: ['flisk-sh/chat', undefined], repository_id: ['1', 1459851765, undefined], repository_owner_id: ['1', undefined],
  ref: ['refs/pull/7/merge', 'refs/heads/other', undefined], ref_type: ['tag', undefined], event_name: ['pull_request', 'pull_request_target', 'push', undefined],
  workflow_ref: ['flisk-sh/gel/.github/workflows/ci.yml@refs/heads/main', 'flisk-sh/gel/.github/workflows/trace-watch.yml@refs/heads/other', undefined],
  runner_environment: ['self-hosted', undefined],
  exp: [T - 61, undefined, '9999999999'], nbf: [T + 61, undefined], iat: [T - 601, T + 61, undefined],
};
for (const [claim, values] of Object.entries(wrong)) test(`a wrong or missing ${claim} is refused`, async () => {
  for (const value of values) expect(await ask(await sign({ [claim]: value }))).toBe(false);
});

test('clocks may differ by a minute', async () => {
  expect(await ask(await sign({ exp: T - 59, nbf: T - 400, iat: T - 400 }))).toBe(true);
  expect(await ask(await sign({ nbf: T + 59, iat: T + 59 }))).toBe(true);
});

test('only RS256 with a key GitHub publishes', async () => {
  for (const header of [{ alg: 'none' }, { alg: 'HS256' }, { alg: 'RS512' }, { kid: undefined }, { kid: '' }, { kid: 'k2' }]) expect(await ask(await sign({}, { header }))).toBe(false);
  expect(await ask(await sign({}, { pair: other }))).toBe(false);
  const [h, , s] = (await sign()).split('.');
  expect(await ask(`${h}.${b64({ ...good, exp: T + 9999 })}.${s}`)).toBe(false); // changed after signing
  expect(await ask(`${b64({ alg: 'none' })}.${b64(good)}.`)).toBe(false);
});

test('it can read nothing else and change nothing', async () => {
  const token = await sign();
  for (const path of ['/api/events', '/api/graph', '/api/groups/state', '/api/groups/', '/']) expect(await ask(token, { path })).toBe(false);
  expect(await ask(token, { method: 'POST' })).toBe(false);
  expect(await ask(token, { path: '/api/groups/state', method: 'POST' })).toBe(false);
});

test('made-up tokens never make Traces call GitHub, and unknown keys at most once a minute', async () => {
  const fetcher = github();
  for (const t of ['x', 'a.b', 'a.b.c', '..', `${b64({ alg: 'RS256', kid: 'k1' })}.${b64('[]')}.aa`, await sign({ repository: 'evil/x' }), await sign({ ref: 'refs/heads/x' }), 'a.b.'.padEnd(5000, 'c')]) expect(await ask(t, { fetcher })).toBe(false);
  expect(fetcher.calls).toBe(0);
  for (let i = 0; i < 20; i++) await ask(await sign({}, { header: { kid: `made-up-${i}` } }), { fetcher });
  expect(fetcher.calls).toBe(1);
  expect(await ask(await sign(), { fetcher })).toBe(true); // the good key still works meanwhile
  expect(fetcher.calls).toBe(1);
});

test('GitHub down: known keys work for a day, then nothing is let in', async () => {
  expect(await ask(await sign(), { fetcher: github({ down: true }) })).toBe(false);
  resetKeys();
  const fetcher = github();
  expect(await ask(await sign(), { fetcher })).toBe(true);
  fetcher.down = true;
  const at = async (hours) => ask(await sign({ iat: T + hours * 3600, nbf: T + hours * 3600, exp: T + hours * 3600 + 300 }), { now: NOW + hours * 3600_000, fetcher });
  expect(await at(23)).toBe(true);
  expect(await at(25)).toBe(false);
});

test('no list, a broken list or an unfinished entry lets nobody in', async () => {
  const token = await sign();
  const [entry] = JSON.parse(READERS);
  for (const list of [undefined, '', 'nonsense', '{}', '[]', '[{}]', ...Object.keys(entry).map((k) => JSON.stringify([{ ...entry, [k]: undefined }]))]) expect(await ask(token, { env: { READERS: list } })).toBe(false);
});

test('the log names the check and holds no part of the token', async () => {
  const lines = [];
  const token = await sign({ ref: 'refs/heads/other' });
  await ask(token, { lines });
  expect(lines).toEqual(['job token refused: no reader (ref)']);
});

test('through the real routes: a refused job token looks like an anonymous request, and groups work with an allowed one', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = github();
  try {
    const n = Math.floor(Date.now() / 1000);
    const live = { iat: n, nbf: n, exp: n + 300 };
    const env = { DB: d1(), READERS };
    const call = (path, token, init = {}) => worker.fetch(new Request(`https://traces.flisk.si${path}`, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } }), env);
    const ok = await call('/api/groups?days=14', await sign(live));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ days: 14, cloudflare: { state: 'off' }, gel: { state: 'off', at: null }, total: 0, groups: [] });
    const refused = [await call('/api/groups', await sign({ ...live, ref: 'refs/heads/x' })), await call('/api/events', await sign(live)), await call('/api/graph', await sign(live)), await call('/api/problems', await sign(live)),
      await call('/api/groups/state', await sign(live), { method: 'POST', body: JSON.stringify({ id: '0123456789abcdef', state: 'fixed' }) })];
    for (const res of refused) { expect(res.status).toBe(404); expect(await res.json()).toEqual({ error: 'not found' }); }
  } finally { globalThis.fetch = real; }
});
