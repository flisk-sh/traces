// The key-free way in: connectors ADR 0149.
import { beforeEach, expect, mock, test } from 'bun:test';
import { PER_MINUTE, report, resetLimits } from '../src/index.js';
import { d1 } from './d1.js';

mock.module('cloudflare:workers', () => ({ WorkerEntrypoint: class { constructor(ctx, env) { this.ctx = ctx; this.env = env; } } }));
const { Intake, default: worker } = await import('../src/worker.js');

const ev = { route: '/api', kind: 'error', why: 'TypeError: x is not a function' };
const rows = (env) => env.DB.prepare('SELECT app, route, kind, why, n FROM traces').bind().all().then((r) => r.results);
beforeEach(resetLimits);

test('a bound app writes a row under the name in its binding', async () => {
  const env = { DB: d1() };
  expect(await new Intake({ props: { app: 'learn' } }, env).report(ev)).toMatchObject({ ok: true, merged: false });
  expect(await rows(env)).toMatchObject([{ app: 'learn', ...ev, n: 1 }]);
});

test('an event cannot name another app', async () => {
  const env = { DB: d1() };
  const res = await report(env, { app: 'learn' }, { ...ev, app: 'ship' });
  expect(res).toEqual({ ok: false, error: 'unknown field "app"' });
  expect(await rows(env)).toEqual([]);
});

test('a binding without a good name is refused', async () => {
  const env = { DB: d1() };
  for (const props of [undefined, {}, { app: '' }, { app: 'Learn' }, { app: 'a b' }, { app: 7 }]) {
    expect((await report(env, props, ev)).ok).toBe(false);
  }
  expect(await rows(env)).toEqual([]);
});

test('words of a person are refused, and a repeat is counted', async () => {
  const env = { DB: d1() };
  expect((await report(env, { app: 'learn' }, { ...ev, prompt: 'hi' })).error).toContain('never stored');
  await report(env, { app: 'learn' }, ev);
  expect((await report(env, { app: 'learn' }, ev)).merged).toBe(true);
  expect((await rows(env))[0].n).toBe(2);
});

test('one app past its limit does not hold back another', async () => {
  const env = { DB: d1() };
  for (let i = 0; i < PER_MINUTE; i++) await report(env, { app: 'learn' }, ev);
  expect((await report(env, { app: 'learn' }, ev)).error).toContain('too many');
  expect((await report(env, { app: 'ship' }, ev)).ok).toBe(true);
});

test('the public address still wants a key, whatever the caller says it is', async () => {
  const res = await worker.fetch(new Request('https://t/v1/trace', { method: 'POST', body: JSON.stringify(ev) }), { DB: d1() }, { props: { app: 'learn' }, waitUntil() {} });
  expect(res.status).toBe(401);
});
