#!/usr/bin/env node
// Writes docs/brief.json: one measured number per brief question (what, who, why, how, where, when).
//   node docs/bench/brief.mjs
// Read from this repo's code, the live site, docs/bench/north-star.json and the list that GEL writes from
// Traces every six hours (counts only, public). Nothing is typed in. Each row carries its own source.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { KINDS } from "../../src/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const day = new Date().toISOString().slice(0, 10);
const json = (f) => JSON.parse(readFileSync(join(root, f), "utf8"));
const WATCH = "https://raw.githubusercontent.com/flisk-sh/gel/trace-watch/trace-watch.json";
const watch = await (await fetch(WATCH)).json();
if (Date.now() - Date.parse(watch.at) > 24 * 3_600_000) throw new Error(`the list of ${watch.at} is older than a day: run Trace watch in flisk-sh/gel first`);
const repos = new Set(Object.values(watch.groups).map((g) => g.repo)).size;
const ns = json("docs/bench/north-star.json");
const status = async (u, init) => (await fetch(u, { redirect: "manual", headers: { "user-agent": "flisk-traces-bench" }, ...init })).status;
// the three public doors, each must answer the way the README says: the page is open, a post without a key and a read without a login are refused
const doors = [
  (await status("https://traces.flisk.si/")) === 200,
  (await status("https://traces.flisk.si/v1/trace", { method: "POST", body: "{}" })) === 401,
  (await status("https://traces.flisk.si/api/events")) === 404,
].filter(Boolean).length;
const tests = readdirSync(join(root, "test")).filter((f) => f.endsWith(".test.js"))
  .reduce((n, f) => n + readFileSync(join(root, "test", f), "utf8").split("\n").filter((l) => /^(test|it)\(/.test(l.trimStart())).length, 0);

const out = {
  what: { value: KINDS.length, unit: "problem kinds", source: "src/index.js" },
  who: { value: repos, unit: "repositories whose errors are followed", source: WATCH },
  why: { value: ns.baseline - ns.value, unit: `rows not stored per ${ns.requests} failing requests`, source: "docs/bench/north-star.json" },
  how: { value: tests, unit: "tests", source: "docs/bench/brief.mjs" },
  where: { value: doors, unit: "public doors answering as designed, of 3", source: "https://traces.flisk.si/" },
  when: { value: watch.score.waiting, unit: "error groups that wait for a fix", source: WATCH },
};
for (const k of Object.keys(out)) out[k].measuredAt = day;
writeFileSync(join(root, "docs/brief.json"), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out, null, 2));
