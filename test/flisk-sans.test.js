import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { d1 } from './d1.js';
import worker, { auth } from '../src/index.js';
import { PAGE } from '../src/page.js';

// Flisk Sans is the one typeface of every Flisk site (flisk-sh/flisk-themes, docs/adr/0001): one shared stylesheet, no font file in this repo.
const SHEET = 'https://flisk.si/assets/fonts/flisk-sans.css?v=1';
const link = `<link rel="stylesheet" href="${SHEET}">`;
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('the main page links the shared stylesheet, uses Flisk Sans and no Inter', () => {
  expect(PAGE).toContain(link);
  expect(PAGE.indexOf(link)).toBeLessThan(PAGE.indexOf('<style>'));
  expect(PAGE).toContain('"Flisk Sans"');
  expect(PAGE).not.toContain('Inter');
  expect(PAGE).toContain('font:450 clamp(34px,6vw,56px)');
  expect(PAGE).toContain('letter-spacing:-.016em');
});

test('the static privacy page links the stylesheet and says GitHub sees the IP address', () => {
  const html = read('../public/privacy/index.html');
  expect(html).toContain(link);
  expect(html).toContain('"Flisk Sans"');
  expect(html).toMatch(/Flisk Sans, loads from GitHub \(raw\.githubusercontent\.com[^)]*\), so GitHub receives your IP address/);
});

test('PRIVACY.md says the typeface comes from GitHub', () => {
  expect(read('../PRIVACY.md')).toMatch(/Flisk Sans, loads from GitHub \(raw\.githubusercontent\.com[^)]*\), so GitHub receives your IP address/);
});

test('the sign-in message page links the stylesheet', async () => {
  const res = await auth(new Request('https://traces.flisk.si/auth/start'), {});
  expect(res.status).toBe(503);
  expect(await res.text()).toContain(link);
});

test('the policy lets the stylesheet and the font files in, and no Google fonts', async () => {
  const res = await worker.fetch(new Request('https://traces.flisk.si/'), { DB: d1() });
  const csp = res.headers.get('content-security-policy');
  expect(csp).toMatch(/style-src [^;]*https:\/\/flisk\.si/);
  expect(csp).toMatch(/font-src [^;]*https:\/\/raw\.githubusercontent\.com/);
  expect(csp).not.toContain('googleapis');
  expect(csp).not.toContain('gstatic');
});
