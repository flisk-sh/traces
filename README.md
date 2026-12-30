# Flisk Traces

Analytics for the backend, but only for what went wrong: errors, requests rerouted away from their planned model, slow or unexpected flows, and hit caps. A normal request writes nothing, so it fits the free tier.

Status: planned. See [openspec/changes/build-tracing](openspec/changes/build-tracing/proposal.md).

It stores no prompts, no answers and no keys. Rows are deleted after 14 days.

MIT licence.


## Send a trace

```bash
curl -X POST https://traces.flisk.si/v1/trace -H "authorization: Bearer $TRACE_KEY" \
  -d '{"route":"/api/ask","kind":"rerouted","why":"Wolf 429, OpenRouter answered","expected":"wolf","actual":"wolf:429>openrouter:ok"}'
```

A Flisk Worker needs no key ([connectors ADR 0149](https://github.com/flisk-sh/connectors/blob/main/docs/adr/0149-an-app-reports-errors-without-a-key.md)). It names itself in its `wrangler.toml`, and Cloudflare passes the name on:

```toml
[[services]]
binding = "TRACES"
service = "flisk-traces"
entrypoint = "Intake"
props = { app = "learn" }
```

`await env.TRACES.report({ route: "/api", kind: "error", why: "..." })` writes the row. The shared client `trace.js` in flisk-sh/gel does this for a whole Worker.

Fields: `route`, `kind` (error, rerouted, slow, unexpected, capped, sampled), `why` are required; `expected`, `actual`, `model`, `effort`, `ms`, `status`, `detail`, `lang`, `req`, `sha`, `tokens`, `cost_micro` are optional. `req` is a request id the app makes up (8 to 64 letters, digits, `_` or `-`), the same in every app that handles the request, so one request can be followed across apps (`GET /api/events?req=<id>`); when a repeat is merged, the first `req` is kept. `sha` is the git commit of the sending app. `tokens` is a count and `cost_micro` is millionths of a US dollar; neither is text. A `req` or `sha` that does not match is dropped. `sampled` is a normal request an app chose to keep (say 1 in 100) so problems can be compared against it; an app that does not send it stores nothing for normal requests, as before. A field that could hold a prompt, answer, key or login is refused. The same event inside a minute is one row with a count. Each app may send 100 a minute.

Read them at https://traces.flisk.si: press Sign in with GitHub (login.flisk.si; the session is the cookie `__Host-flisk_traces`, signed with `SESSION_SECRET`, kept for 7 days). Only the logins in `ADMIN_LOGINS` may read. Scripts can use `GET /api/events?days=7&app=chat&kind=rerouted` with `Authorization: Bearer $ADMIN_KEY`.

The `/api/events` response reports the effective `days` value. The default is 7 for a missing, zero, or nonnumeric value; other numeric values are clamped to 1–14. Omit `app` or `kind` to leave that filter open. An explicit `kind` must be `error`, `rerouted`, `slow`, `unexpected`, `capped`, or `sampled`. Other values return HTTP 400.

## The first page: problems

`GET /api/problems?app=chat` (a signed-in person or `ADMIN_KEY`) is what the page opens on: one line for each cause over the 14 days that are kept, in five sections. `broken` is not fixed yet, `fixing` has an open repair, `fixed` has a merged one, `limits` is slow, rerouted or at a free limit, `quiet` has stopped or was set aside. `sign` says how a problem and each of its groups stands and `pr` which pull request repairs it; `GET /api/events` has the same two in `now` for each row. The page shows them in the column "Fixed by" ([docs/adr/0003](docs/adr/0003-every-error-shows-if-it-is-fixed-and-by-which-pull-request.md)). Error groups with one cause are one problem: a free limit that ran out (`src/limits.js`), the same sentence in three or more apps, or a group that Gel found to be the same as another. Why and how: [docs/adr/0002](docs/adr/0002-the-first-page-shows-one-line-for-each-cause.md).

Gel's job Trace watch publishes what it does about each group in a [public file](https://github.com/flisk-sh/gel/blob/trace-watch/trace-watch.json). Traces reads it (`GEL_LIST` in `wrangler.toml`, at most once in five minutes in each place that Cloudflare answers from) and shows it as `fix`. Traces never writes to Gel, and Gel's word never changes a person's mark.

## Error groups

The GEL job Trace watch may also read `GET /api/groups`, and nothing else, with the token GitHub Actions gives it. There is no key: [ADR 0150](https://github.com/flisk-sh/connectors/blob/main/docs/adr/0150-gel-reads-traces-with-a-github-oidc-token.md) lists the checks, `READERS` in `wrangler.toml` lists the allowed jobs.

`GET /api/groups?days=14&app=chat&kind=error&state=open` lists the errors as groups, with the same access as `/api/events`. `sampled` rows are left out unless `kind=sampled` asks for them: Analytics sends what visitors did on each Flisk website that way (analytics ADR 0035). A group is every row with the same app, route, kind, cleaned `why` (numbers, ids and durations removed) and place (`detail` without line numbers). Each group has `id` (16 hex characters, stable), `app`, `repo` (from `src/repos.js`, `null` for an app that is not listed), `route`, `kind`, `why`, `place`, `count`, `first_seen`, `last_seen`, `commits` (`sha`, `count`, `first`, `last`, oldest first), `sample` (the latest row), `state` (`open`, `fixing`, `fixed`, `ignored`: a person's mark), `regressed` (marked fixed, then seen again), `last_24h`, `statuses` (events for each HTTP status that `why` leaves out), `impact` (`failed`, `recovered`, `slow`, `limit`), `cause` (`null` or `id`, `type` `limit` or `shared`, `title`) and `fix` (what Gel does: `null` or `status`, `pr`, `how`, `verdict`, `as`, `at`, `came_back`). Groups are computed from the rows when asked; only a person's mark is stored (table `trace_groups`). `POST /api/groups/state` with `{"id": "<group id>", "state": "fixing"}` (`application/json`) sets a mark. The page sets it under each problem. Why and how: [docs/adr/0001](docs/adr/0001-error-groups-are-computed-when-they-are-read.md).

## Errors that Cloudflare keeps

Cloudflare sees errors that an app cannot send, such as a Worker it stopped. When the groups are read and the last look is more than an hour old, Traces asks Cloudflare for counts of error messages, at most once an hour, and adds them as rows with `source` = `cloudflare` ([ADR 0152](https://github.com/flisk-sh/connectors/blob/main/docs/adr/0152-traces-reads-the-errors-cloudflare-keeps.md)). An error the app sent itself is not added again, unless the app could only say "a request failed with 500". The answer of `/api/groups` has `cloudflare.state`: `off` (no key), `fresh`, `read` or `failed`. A group known only from Cloudflare has `source: "cloudflare"`.

Nothing is kept about Ship, because it serves other people's apps. For sign-in and accounts only the kind of error is kept. Addresses, emails and text in quotes are taken out, and a path keeps only the part our own code names.

The key is read-only. flisk-sh/secrets makes it as `CLOUDFLARE_LOGS_TOKEN`, and the deploy puts it into the Worker after Cloudflare has answered a question with it (`scripts/worker-secrets.mjs`). Without it nothing is asked.

## Failed builds

A run that was asked to build something and failed sends one trace: `kind` is `unexpected`, `why` starts with the code and a colon, and `actual` is short fixed words such as `computer=browser steps=8/8 published=0` (`computer` is `browser`, `fleet` or `none`). A run that worked sends nothing. One exception: `build.offline_system` is also sent when the system was refused and a one-page demo was published instead (`published=1`), because the system that was asked for was not built.

| code | what happened |
|---|---|
| `build.no_link` | a publish, site or system step failed and no link came out |
| `build.out_of_steps` | the step budget ended with no link |
| `build.offline_system` | a system of services was asked of a computer with no network |
| `build.claimed_success` | no link, a build was attempted, and the reply reads as if it was made |
| `build.missing_file` | publish was refused because a linked file was never written |

The page lists them first, under "Builds that failed". Scripts get the same grouping as `builds` in `GET /api/events`:

```json
"builds": { "total": 3, "previous": 1, "groups": [
  { "code": "build.no_link", "count": 3, "previous": 1, "last": "2026-12-07T09:30:00.000Z", "computers": { "browser": 2, "fleet": 1 } } ] }
```

`builds` follows `days` and `app`, not `kind`. `previous` counts the same length of time just before. It is `null` when `days` is over 7, because only 14 days are kept. A group with `count` 0 failed in the period before and not in this one.

## Deploy

```bash
bunx wrangler@4 d1 execute flisk-jobs --remote --file schema.sql   # a free account is at its D1 limit, so the table shares flisk-jobs
bunx wrangler@4 d1 migrations apply flisk-jobs --remote             # columns added since; the deploy workflow does this too
bunx wrangler@4 secret put TRACE_KEYS               # chat:<key>,inference:<key>   (openssl rand -hex 24 for each key)
bunx wrangler@4 secret put SESSION_SECRET           # openssl rand -hex 32
bunx wrangler@4 secret put ADMIN_KEY                # optional, for scripts
bunx wrangler@4 deploy
```
