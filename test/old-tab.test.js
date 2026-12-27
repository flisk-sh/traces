// Two accounts in one browser: a page that was opened as one of them shows and changes nothing after a switch (src/old-tab.js).
import { expect, test } from 'bun:test';
import worker from '../src/index.js';
import { auth } from '../src/session.js';
import { d1 } from './d1.js';

const O = 'https://traces.flisk.si';
const env = () => ({ DB: d1(), PUBLIC_ORIGIN: O, SESSION_SECRET: 'sess', LOGIN_PUBLIC_KEY: 'k', ADMIN_LOGINS: 'ada,ben', ADMIN_KEY: 'adm' });
const cookieOf = async (e, login, id) => (await auth.cookie(e, { login, id })).split(';')[0];
const get = (e, path, headers) => worker.fetch(new Request(O + path, { headers }), e);

test('the page names its account and offers to switch', async () => {
  const e = env(), html = await (await get(e, '/', { cookie: await cookieOf(e, 'ada', 1) })).text();
  expect(html).toContain('<i id="me" data-id="1" hidden>');
  expect(html).toContain('href="/auth/start?switch=1"');
  expect(html).toContain('<span data-flisk-login data-flisk-as="1" hidden>ada</span>');
  expect(await (await get(e, '/', {})).text()).not.toContain('id="me"');
  const to = new URL((await get(e, '/auth/start?switch=1', {})).headers.get('location'));
  expect(to.searchParams.get('prompt')).toBe('select_account');
});

test('after a switch the old tab reads and changes nothing', async () => {
  const e = env(), cookie = await cookieOf(e, 'ben', 2);
  for (const path of ['/api/events', '/api/graph', '/api/groups']) expect((await get(e, path, { cookie, 'x-flisk-account': '1' })).status).toBe(409);
  const post = await worker.fetch(new Request(`${O}/api/groups/state`, { method: 'POST', headers: { cookie, 'x-flisk-account': '1', 'content-type': 'application/json' }, body: '{}' }), e);
  expect(post.status).toBe(409);
});

test("the org bar's Log out in the old tab leaves the other account signed in", async () => {
  const e = env(), cookie = await cookieOf(e, 'ben', 2);
  const old = await get(e, '/auth/signout?as=1', { cookie });
  expect([old.status, old.headers.get('location'), old.headers.get('set-cookie')]).toEqual([303, '/', null]);
  for (const path of ['/auth/signout?as=2', '/auth/signout']) expect((await get(e, path, { cookie })).headers.get('set-cookie')).toContain('Max-Age=0');
});

test('its own page, a page from before this check and a script with a key go on', async () => {
  const e = env(), cookie = await cookieOf(e, 'ben', 2);
  expect((await get(e, '/api/events', { cookie, 'x-flisk-account': '2' })).status).toBe(200);
  expect((await get(e, '/api/events', { cookie })).status).toBe(200);
  expect((await get(e, '/api/events', { authorization: 'Bearer adm' })).status).toBe(200);
});
