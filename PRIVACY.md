# Privacy

<!-- gel:privacy facts=8fcfbc71 -->

This page says what this app stores and who it talks to. GEL wrote it from what the code does, so it only lists what the code shows. Where GEL could not read a fact, the page says so.

## What is stored

The database holds these tables and fields:

- `trace_groups`: app, changed, first_seen, id, state
- `trace_sources`: failed, name, read_to
- `traces`: actual, app, cost_micro, created, detail, effort, expected, id, kind, lang, last, model, ms, n, req, route, sha, source, status, tokens, why

Rows of kind `sampled` from Flisk Analytics hold what visitors did on Flisk's own websites as sums: visits, bounce rate and the places clicked on the home page, never words or anything about one visitor. They are deleted after 14 days like other rows.

## Cookies

The app sets these cookies:

- `__Host-flisk_traces`: kept for 7 days
- `__Host-flisk_traces_state`: kept for 600 seconds

## Other services

The code calls or loads these hosts:

- analytics.flisk.si
- flisk.sh (a script: flisk.sh/a.js)
- flisk.si (a script: flisk.si/assets/bar.js, flisk.si/assets/footer.js)

The typeface, Flisk Sans, loads from GitHub (raw.githubusercontent.com, with its stylesheet from flisk.si), so GitHub receives your IP address.

## Errors that Cloudflare keeps

Cloudflare runs our apps and keeps their error messages for 7 days. This app asks api.cloudflare.com for them, at most once an hour, and stores how often each message came, from which app and from which part of it. They are deleted after 14 days, like every other row. It does not ask for visits, IP addresses or browsers. Web and email addresses and text in quotes are cut out of a message. From the sign-in and account apps only the kind of error is stored, and nothing at all from apps that other people run on Ship. Only the owner and one job of ours can read them.

## Signing in

Sign-in goes through login.flisk.si (GitHub).

## What is public

- Nothing that Cloudflare answers is printed, only how many kinds of error there are: this log is public.
- The allowed jobs are public ids in wrangler.

## Contact

Questions or a request to remove your data: open an issue at https://github.com/flisk-sh/traces/issues.

Last generated: 2026-12-25

<!-- gel:wrote 0431cd8e 399c5dee 54135730 effc03e1 9ec49761 30a9295c 5d950112 3ec476a8 9850c2ca 7324d37a 66a3dfc7 6678c2c7 752380ae bab86649 b3b64530 d8c3c23a 780c9a20 84cb2cdf 21a7eeaf 834b1946 77b62a3c f8eaa96d 79737c4f ef00d109 a6263196 -->
