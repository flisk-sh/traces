#!/usr/bin/env node
// North star: rows stored per 100 failing requests, through the real ingest() code of this repo.
//   node bench/north-star.mjs
// The promise (README): "a normal request writes nothing, so it fits the free tier", and the same event inside a minute
// is one row with a count. The live ingest needs a key (401 without one), so this runs the SAME ingest() the Worker
// runs, in Node, against an in-memory stand-in for the D1 table that answers the three statements record() issues
// (look for the same event in the last minute, bump its count, insert a row) and counts rows inserted.
// Workload: one app sends 100 failing requests in one minute, 10 distinct failures (route + reason) in turn, each one
// valid and accepted by the per-minute limit (100). Baseline: a plain logger that writes one row per failing request = 100.
// No network, no login, no secrets, nothing is written anywhere.
import { ingest, resetLimits, KEEP_DAYS, PER_MINUTE } from "../src/index.js";
import { execFileSync } from "node:child_process";

const requests = 100, distinct = 10;
const rows = [];
let inserts = 0, updates = 0;
const db = {
  prepare(sql) {
    return {
      bind(...a) {
        return {
          async first() { // the "same event in the last minute" lookup
            const [app, route, kind, why, since, actual, lang] = a;
            const hit = [...rows].reverse().find((r) => r.app === app && r.route === route && r.kind === kind && r.why === why && r.last >= since
              && (kind !== "rerouted" || ((r.actual ?? null) === actual && (r.lang ?? null) === lang)));
            return hit ? { id: hit.id } : null;
          },
          async run() {
            if (/^UPDATE traces/.test(sql)) { const r = rows.find((x) => x.id === a[1]); r.n++; r.last = a[0]; updates++; return {}; }
            if (/^INSERT INTO traces/.test(sql)) { rows.push({ id: rows.length + 1, app: a[1], route: a[2], kind: a[3], why: a[4], actual: a[6], lang: a[12], last: a[13], n: 1 }); inserts++; return {}; }
            return {}; // DELETE of rows past the keep window: none are that old here
          },
        };
      },
    };
  },
};
const env = { DB: db, TRACE_KEYS: "bench:benchkey" };
resetLimits();
let accepted = 0;
for (let i = 0; i < requests; i++) {
  const d = i % distinct;
  const res = await ingest(new Request("https://traces.example/v1/trace", {
    method: "POST", headers: { authorization: "Bearer benchkey" },
    body: JSON.stringify({ route: `/api/route${d}`, kind: "error", why: `upstream ${500 + d} on route ${d}` }),
  }), env, null);
  if (res.status === 200) accepted++;
}
if (accepted !== requests) throw new Error(`only ${accepted} of ${requests} requests were accepted; the workload is not valid`);
const sha = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: new URL("..", import.meta.url).pathname }).toString().trim();
console.log(JSON.stringify({
  value: rows.length, baseline: requests, unit: `rows stored per ${requests} failing requests`,
  requests, distinct, inserts, updates, keepDays: KEEP_DAYS, perMinuteLimit: PER_MINUTE, commit: sha,
  measuredAt: new Date().toISOString(), run: process.env.GITHUB_SERVER_URL ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : "local",
}, null, 2));
