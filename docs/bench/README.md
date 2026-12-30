# North star: rows stored per 100 failing requests

Serves the org North Star: [docs/NORTH_STAR.md](https://github.com/flisk-sh/.github/blob/main/docs/NORTH_STAR.md).

**Promise:** "A normal request writes nothing, so it fits the free tier", and the same event inside a minute is one row
with a count. The metric is how many rows a burst of failures leaves in the table.

**Measure:** `node docs/bench/north-star.mjs` (Node 18+, no dependencies, no network, no secrets). It runs this repo's real
`ingest()` from `src/index.js`, 100 valid failing requests from one app in one minute, 10 distinct failures (route and
reason) in turn, against an in-memory stand-in for the D1 table. The stand-in answers the three statements `record()`
issues (find the same event in the last minute, bump its count, insert a row) and counts the rows. The output is
`docs/bench/north-star.json` (`value` rows stored, `baseline` rows a plain logger would write and the date).

**Baseline:** a plain logger writes one row per failing request: 100. That is by definition, not a second measured
system.

**Target:** 5x fewer rows (`baseline / value >= 5`). **Last run:** 10 rows for 100 requests = 10x.

**Limits, so the number is not read as more than it is:**
- It is not the live service. The live ingest answers 401 without a key and reading needs a GitHub sign-in, so a script
  with no secrets cannot measure the live table. A planted workload is not real traffic.
- It measures rows stored, not D1 writes: the 90 merges are `UPDATE`s, so `writes` stay at 100 (see `inserts` and
  `updates` in the result). Rows are what fill storage; writes are what the daily free limit counts.
- The target is a property of the dedupe code, so a refactor that breaks merging fails it. It does not say anyone uses
  traces. The real north star is the `north_star_candidate` in `docs/gel.json` (hours from problem to fix), not
  measured yet: owner odykyi, review by 2027-02-27, with the conditions to promote it written there.

# The brief

`node docs/bench/brief.mjs` writes `docs/brief.json`. Sources: `src/index.js` (problem kinds), the list that GEL
writes from Traces every six hours (`trace-watch.json` in flisk-sh/gel: how many repositories, how many groups wait), `docs/bench/north-star.json`, a count of `test(` in `test/`, and
three live requests to https://traces.flisk.si/ (page open, post without key refused, read without login refused).
