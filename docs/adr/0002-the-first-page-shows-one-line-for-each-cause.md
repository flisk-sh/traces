# 0002. The first page shows one line for each cause, and what is done about it

Date: 2026-12-27. Status: accepted by the owner's request of the same day ("improve traces as well make adr"). Continues [ADR 0001](0001-error-groups-are-computed-when-they-are-read.md). Gel's half is [gel ADR 0044](https://github.com/flisk-sh/gel/blob/main/docs/adr/0044-trace-watch-turns-error-groups-into-reverts-and-fix-list-entries.md) and the ADRs after it.

## Context

On 2026-12-27 the owner copied the rows of the page into a chat and asked to have them fixed. That is the page failing at its job: it did not say which lines mattered. What was wrong with it:

- **One cause took many lines.** On 2026-12-26 the free storage of the whole Cloudflare account ran out. Gel's list of that night had 35 error groups, and 16 of them, in 13 apps, were this one limit.
- **Harmless and harmful stood side by side.** A request that another model answered looked like one that nobody answered.
- **Nothing said if an error was new, being repaired, or over.** Gel knew, in a file of its own. A person's mark was the only state in Traces, and nobody sets marks.
- **A group hid its status.** Numbers are taken out of a group's sentence, so "failed with 500" and "failed with 503" became "failed with <n>".
- **Some rows gave nothing to go on.** "a request failed with 500" came from the app, and Cloudflare's row with the real message was dropped because the app "had told us already".
- The groups of ADR 0001 were on the third tab.

## Decision

1. **The page opens on problems.** A problem is one cause with all its error groups. The sections are, in this order: needs a repair, being repaired, slow or rerouted or at a limit, stopped. The last two are folded. One sentence on top says how many need a repair. This tab takes the place of the Groups tab; the rows stay one tab away.
2. **Three things make groups one problem.**
   - *A limit*: a fixed sentence that means a free limit ran out (`src/limits.js`). Today that is the account's storage and the free AI models.
   - *A shared sentence*: the same last part of the sentence in three or more apps. This catches the next outage without a new rule. Sentences that say nothing ("a request failed with <n>") never count.
   - *Gel's finding*: Gel looked at a group and named another one with the same cause.
3. **A limit never hides a bug.** "every free model failed" once held a prompt that was too long. It counts as a limit only when every reason listed beside it is a busy model, and never when the list was cut off at 200 characters.
4. **`impact` says what it meant for the person:** `failed`, `recovered`, `slow` or `limit`.
5. **Traces reads what Gel does; Gel does not write here.** Trace watch publishes a status for each group id in a public file on gel's branch `trace-watch`. Traces reads it at most once in five minutes in each place that Cloudflare answers from, checks every field, and shows it as `fix`. A file that cannot be read changes nothing, and the page says so.
6. **Gel's word is never copied into `state`.** `state` is a person's mark, and Trace watch skips a group whose `state` is not `open`. Copying would make Gel stop looking at the groups that it is repairing.
7. **"Repaired" is said only when Gel says fixed.** An error that went silent is "stopped". An error seen after its repair "came back" and stands among those that need one.
8. **Stopped means not seen for a day.** A step of a course is reported once, so it stays for three days. A row from Cloudflare has the time when the look began, so it stays for two.
9. **The status is counted.** `statuses` holds the events for each HTTP status that the sentence leaves out.
10. **Cloudflare's message is kept beside an app that knew only the status,** and a line of a stack is not taken for a message.
11. **Nothing that exists changes its meaning.** Group ids, `state`, the order and the limit of 100 in `GET /api/groups` stay, and so does the one job that may read it. All new fields are added beside the old ones. `GET /api/problems` is new, for a signed-in person or `ADMIN_KEY`.
12. **Nothing more is stored.** No new table, column or field. Everything here is computed when it is read.

## Options

| Option | Good | Bad |
|---|---|---|
| **Compute causes when read, and read Gel's public file (chosen)** | No write, no new key, a rule can change at any time | A rule for a limit is a sentence that somebody may reword |
| Gel writes its status into Traces | Fresh to the second | A second right to write, held by a public repository's job; two owners of one state |
| Store problems in a table | Longer memory than 14 days | Writes for each error, in a shared database on the free plan |
| Let a model name the cause | Finds more | Costs a call for each look; error text is not to be trusted; a wrong answer hides a bug |
| Fold everything that happens in the same minutes | Also catches "a request failed with 500" during an outage | Hides a real bug that happens at the same time |
| Keep longer texts, so that nothing is cut | More to go on | Stores more of what a person may have typed. That is the owner's decision, not made here |

## Consequences

- Good: the outage of 26 December is one line instead of 16, and it does not stand among the bugs.
- An outage still leaves some lines of its own: an app that says only "a request failed with 500", and sign-in, whose text is not kept.
- Three apps that have different bugs with the same words are one problem. Each group is still listed inside it, with its own mark.
- When a provider or Cloudflare rewords a limit, its groups come back among those that need a repair. That is noise, but hides nothing.
- Gel's file is written every six hours, so a repair can be open for a while before the page shows it. The page says how old the file is.
- Cloudflare's message beside "a request failed with 500" makes two groups of one failure. One of them says what happened.
- The page always looks at all 14 days: with fewer, an old error would look new. It asks for the rows once; the old first page asked three questions.

## How it is checked

`test/problems.test.js` runs each rule above, `test/page.test.js` runs the page's own script on answers, and `test/groups.test.js` pins one group id.
