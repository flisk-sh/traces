#!/usr/bin/env bun
// The deploy gives the Worker what it needs to read Cloudflare's logs (src/cloudflare.js, flisk-sh/connectors ADR 0152):
// - CF_ACCOUNT_ID: copied from CLOUDFLARE_ACCOUNT_ID when missing.
// - CF_LOGS_TOKEN: CLOUDFLARE_LOGS_TOKEN, made and replaced by flisk-sh/secrets. It is put only after Cloudflare answered the Worker's own
//   question with it, in the shape the Worker knows. A token that fails is not put: the Worker keeps the one it has, or stays off.
// Nothing that Cloudflare answers is printed, only how many kinds of error there are: this log is public.
import { execFileSync } from 'node:child_process';
import { ask, rowsOf } from '../src/cloudflare.js';

const DAY = 24 * 3600_000;

/** Tries the token with the real question. Returns { ok: true, kinds } or { ok: false, why }; `why` never holds the token or an answer. */
export async function tryToken(account, token, { fetcher = fetch, now = Date.now() } = {}) {
  try {
    const res = await ask({ CF_ACCOUNT_ID: account, CF_LOGS_TOKEN: token }, now - DAY, now, fetcher);
    if (!res.ok) return { ok: false, why: `Cloudflare answered ${res.status}` };
    let answer;
    try { answer = await res.json(); } catch { return { ok: false, why: 'Cloudflare did not answer with JSON' }; }
    try { return { ok: true, kinds: rowsOf(answer).length }; } catch { return { ok: false, why: 'Cloudflare answered in a shape that Traces does not know' }; }
  } catch { return { ok: false, why: 'Cloudflare could not be reached' }; }
}

/** Pure: the secrets to put, given the names the Worker has. */
export const plan = (existing, { account, token }) => [
  ...(account && !existing.includes('CF_ACCOUNT_ID') ? [['CF_ACCOUNT_ID', account]] : []),
  ...(token ? [['CF_LOGS_TOKEN', token]] : []),
];

if (import.meta.main) {
  const say = (line) => process.stdout.write(`${line}\n`);
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_LOGS_TOKEN: token } = process.env;
  if (!token || !account) say('No CLOUDFLARE_LOGS_TOKEN yet: Traces does not read the logs of Cloudflare');
  else {
    const tried = await tryToken(account, token);
    if (!tried.ok) say(`::warning::CLOUDFLARE_LOGS_TOKEN was not put into the Worker: ${tried.why}`);
    else {
      say(`Cloudflare accepts the token: ${tried.kinds} kinds of error in the last 24 hours`);
      // Values go to wrangler on stdin, never as arguments or log lines.
      const wrangler = (args, input) => execFileSync(process.execPath, ['x', 'wrangler@4', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'inherit'] });
      const names = JSON.parse(wrangler(['secret', 'list', '--format', 'json'])).map((s) => s.name);
      for (const [name, value] of plan(names, { account, token })) { wrangler(['secret', 'put', name], value); say(`set ${name}`); }
    }
  }
}
