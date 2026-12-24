# 0001. Error groups are computed when they are read

Date: 2026-12-24. Status: accepted by the owner's decision of the same day that the fixer is a GEL job ([.github ADR 0006](https://github.com/flisk-sh/.github/blob/main/docs/adr/0006-the-platform-course-finds-our-bugs.md), decision 4). This is the Traces half of order of work step 6. The GEL half is [gel's ADR for Trace watch](https://github.com/flisk-sh/gel/tree/main/docs/adr). How GEL proves who it is to Traces is not decided here: that is a connectors ADR the owner reviews first.

## Context

- A row in `traces` is one event: `app`, `route`, `kind`, `why`, `detail`, `sha` (the commit of the sending app), a count `n` for repeats inside one minute, and a few numbers. Rows are deleted after 14 days.
- Nothing says that two rows are the same error. A job that wants to fix errors has to read 100 rows and guess.
- The table lives in `flisk-jobs`, a D1 database that all our Workers share. The account is on the free plan and the database is at its limit, so every extra write and every extra table counts.
- The client in gel (`templates/shared/trace`) already cleans the message and gives the first place in our code as `detail`, for example `save index.js:120:7`. The line and column change with every edit, and numbers in a message (`1532 ms`, `row 4821`) change with every call.

## Decision

1. **A group is the rows that share a fingerprint.** The fingerprint is `app`, `route`, `kind`, the cleaned `why` and the place from `detail`.
   - Cleaning means: ids (UUIDs, hex strings with a digit, long mixed ids), durations (`1532 ms`, `2.5 seconds`) and all other numbers are replaced by `<id>`, `<time>` and `<n>`; the place loses its `:line:column`.
   - The group id is 16 hex characters from two 32-bit FNV-1a hashes of the fingerprint (`hash16` in `src/groups.js`). It names a group; it is not a secret and protects nothing. A test pins one id, because a change of the rule would orphan every saved decision.
   - `sha` is not in the fingerprint: the commits are what we want to see inside a group.
2. **Groups are computed when they are read, from the rows.** One SQL query groups the rows of the last 14 days by `(app, route, kind, why, detail, sha)` and adds up `n`. JavaScript then merges those lines by fingerprint and fills in: first seen, last seen, count, the list of commits (each with its count and first and last time, oldest first), and the latest row as a sample. No row is written for an error that nobody has decided on.
3. **One small table keeps only a decision.** `trace_groups (id, state, app, first_seen, changed)` has a row when a person (or later a job) marks a group `fixing`, `fixed` or `ignored`. `open` is the default and has no row; marking a group open deletes its row. A group can be marked only while it has rows now or already has a mark, so the table cannot fill with invented ids.
   - `first_seen` is kept in that row, because the rows it came from are deleted after 14 days.
   - A group marked `fixed` that is seen again after the mark is reported as `open` with `regressed: true`. The stored mark stays, so the history is not lost.
4. **The repository comes from a map in this repository** (`src/repos.js`): chat, inference (`flisk-sh/flisk-inference`), fleet, gardener, grow, bot, jobs, brain, learn, ship, platform and business. An app that is not in the map has `repo: null`. A person adds a line when a new app connects.
5. **`GET /api/groups`** returns `{ days, total, groups }`, at most 100 groups, with `?days=` (1 to 14), `?app=`, `?kind=` and `?state=`. Sampled requests are never in a group. It uses the same access rule as `/api/events`: a signed-in login from `ADMIN_LOGINS`, or `Authorization: Bearer <ADMIN_KEY>`, otherwise 404. The rule is one function, `mayReadApi`, now used by events, graph and groups, so the three cannot drift apart.
6. **`POST /api/groups/state`** with `{ id, state }` sets a mark, under the same access rule. It accepts only `application/json`, so a form on another site cannot send it with a signed-in person's cookie.
7. **The admin page gets a Groups tab** behind the same sign-in: the group, its repository, how often, the commits it was seen on, and a list to set the state.
8. **The migration is additive.** `migrations/0002_trace_groups.sql` creates one table with `IF NOT EXISTS` and touches nothing else; `schema.sql` holds the same statement. The deploy applies it (see the pull request): `deploy-worker.yml` runs `d1-apply.mjs` before the Worker is deployed, which runs `schema.sql` and `wrangler d1 migrations apply` against `flisk-jobs`. Until then the API still answers: a missing table reads as "no decisions".

## Options

| Option | Good | Bad |
|---|---|---|
| **Compute from rows, one small table for state (chosen)** | No write per error; groups can never disagree with the rows; the rule can change and every group follows; the new table grows only with decisions | Each read scans the rows of 14 days; first seen is lost after 14 days unless a decision keeps it |
| A groups table updated on every ingest | `first_seen` and counts last longer than 14 days; cheap reads | Every error writes twice, in a database at its limit; two sources that can disagree; a new rule needs a rebuild |
| Keep a group row only for a group seen more than once | Fewer rows | Needs a read before each write; still a write for each repeat |
| Group in the sending app | No work in Traces | Nine different rules; the shared client would need the history |
| Hash with `crypto.subtle` (SHA-256) | Standard | Async, and the id is not a secret; 64 bits of FNV are enough for a few hundred groups |
| Keep the line number in the place | Exact | A new group on every edit of the file |

**Cost of reading.** The table held 389 rows in 14 days (see ADR 0006). A read scans those rows once for the groups and reads a handful of sample rows by id. At 100 times that, a read is still a few tens of thousands of rows a day for a job that runs every 6 hours and a person who opens a page. If the table passes about 50,000 rows, move the grouping to a table (second option) with a new ADR.

## Consequences

- Good: the owner and GEL can see each bug once, with a count, a repository and the commits it appeared on. No model is needed for that.
- `first_seen` is at most 14 days old unless someone marked the group. A group that began before that looks as if it began 14 days ago.
- Two different bugs can share a group when they have the same app, route, kind, cleaned message and place. Two sentences that differ only in a number are one group on purpose.
- The sample row and `why` are text that a Worker made from an error. `/api/groups` is behind the sign-in, and a reader (a person or a job) must treat the text as data. GEL publishes none of it (gel's ADR).
- Nothing here lets GEL read. Access for a job is the connectors ADR; until then only a person with the sign-in, or a script with `ADMIN_KEY`, can call `/api/groups`.
- A mark is a person's word. Nothing marks a group `fixed` by itself; GEL's job decides in its own list that a group stopped after a fix.
