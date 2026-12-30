#!/usr/bin/env node
// Writes docs/brief.json: one measured number per brief question (what, who, why, how, where, when).
//   node docs/bench/brief.mjs
// Read from this repo's code, the live site, docs/bench/north-star.json and docs/analytics-30d.json (Flisk Analytics, copied
// as returned). Nothing is typed in. Each row carries its own source.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { KINDS } from "../../src/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const day = new Date().toISOString().slice(0, 10);
const json = (f) => JSON.parse(readFileSync(join(root, f), "utf8"));
const copy = json("docs/analytics-30d.json"), analytics = copy.current;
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
  who: { value: analytics.visitors, unit: "visitors, 30 days", source: "docs/analytics-30d.json" },
  why: { value: ns.baseline - ns.value, unit: `rows not stored per ${ns.requests} failing requests`, source: "docs/bench/north-star.json" },
  how: { value: tests, unit: "tests", source: "docs/bench/brief.mjs" },
  where: { value: doors, unit: "public doors answering as designed, of 3", source: "https://traces.flisk.si/" },
  when: { value: analytics.viewsPerVisit, unit: "pageviews per visit", source: "docs/analytics-30d.json" },
};
// the copy of Flisk Analytics is as old as the day it was read, not as this run
for (const k of Object.keys(out)) out[k].measuredAt = out[k].source === "docs/analytics-30d.json" ? copy.readOn : day;
writeFileSync(join(root, "docs/brief.json"), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out, null, 2));
