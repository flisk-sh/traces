// The deploy step that gives the Worker its key for Cloudflare's logs. No answer here is a real one.
import { expect, test } from 'bun:test';
import { plan, tryToken } from '../scripts/worker-secrets.mjs';

const GOOD = { success: true, result: { calculations: [{ aggregates: [{ count: 2, groups: [{ key: '$metadata.service', value: 'flisk-chat' }, { key: '$metadata.trigger', value: 'POST /api/run' }, { key: '$metadata.type', value: 'cf-worker' }, { key: '$metadata.error', value: 'private words' }] }] }] } };
const answers = (body, status = 200) => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

test('a token is used only after the real question was answered in the known shape', async () => {
  let asked;
  const ok = await tryToken('acc', 'tok', { now: Date.parse('2026-12-24T21:00:00Z'), fetcher: async (url, init) => { asked = [url, init]; return Response.json(GOOD); } });
  expect(ok).toEqual({ ok: true, kinds: 1 });
  expect(asked[0]).toBe('https://api.cloudflare.com/client/v4/accounts/acc/workers/observability/telemetry/query');
  expect(asked[1].headers.authorization).toBe('Bearer tok');
  expect((await tryToken('acc', 'tok', { fetcher: answers({ success: false }, 403) })).ok).toBe(false);
  expect((await tryToken('acc', 'tok', { fetcher: answers({ success: true, result: { other: 'private words' } }) })).ok).toBe(false);
});

test('what it says about a refusal holds neither the token nor the answer', async () => {
  const down = async () => { throw new Error('tok private words'); };
  for (const fetcher of [answers('private words'), answers('private words', 500), answers({ success: true, note: 'private words' }), down]) {
    const said = JSON.stringify(await tryToken('acc', 'tok-secret', { fetcher }));
    expect(said).toContain('"ok":false');
    expect(said).not.toMatch(/private words|tok/);
  }
});

test('the account is copied once, a new token every time', () => {
  expect(plan([], { account: 'a', token: 't' })).toEqual([['CF_ACCOUNT_ID', 'a'], ['CF_LOGS_TOKEN', 't']]);
  expect(plan(['CF_ACCOUNT_ID', 'CF_LOGS_TOKEN'], { account: 'a', token: 't2' })).toEqual([['CF_LOGS_TOKEN', 't2']]);
});
