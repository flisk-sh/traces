# 0003. Every error shows if it is fixed, and by which pull request

Date: 2026-12-27. Status: accepted by the owner's question of the same day ("why i not see links icons that its fixed and pr link, also many new not fixed why"). Continues [ADR 0002](0002-the-first-page-shows-one-line-for-each-cause.md) and changes its points 1 and 7.

## Context

ADR 0002 went live at noon. In the evening the owner opened the Rows tab and could not see what had been repaired that day. Four reasons:

- The rows said nothing about repairs. Only the Problems tab did.
- On Problems the pull request was visible only after opening a line, and a repair that is being watched stood under "being repaired", though it was live.
- Gel knew a repair only by the name of its branch. The repairs of that day were made by hand in other branches, so Gel still called those errors open.
- Rows stay for 14 days, also after the repair. A list full of the past reads like a list of what is broken now.

## Decision

1. **One word for how an error stands,** made in one place (`signOf` in `src/problems.js`) and shown the same way on a problem, on each group in it and on each row: fixed, fixed and being watched, being repaired, came back, not fixed yet, needs you, free limit, answered late or by another way, stopped, set aside.
2. **The pull request has its own column, "Fixed by",** on Problems and on Rows, also on a phone. Where there is no pull request, the column says why in plain words. When the error came back, it says "came back" and after which pull request. (Changed the same evening: the first version put the word and the link under the text of a row, and the owner did not find them.)
3. **"Fixed" needs a repair.** It is shown for a person's mark, for a repair that Gel followed to its merge, and for a limit whose cause we removed. An error that only went silent is "stopped, no repair known", also when something else was merged in that repository.
4. **A merged repair is "being watched"** until Gel has seen the error stay away ([gel ADR 0081](https://github.com/flisk-sh/gel/blob/main/docs/adr/0081-an-error-from-traces-is-settled-only-when-it-stays-away.md)). An event later than an hour after the merge makes it "came back" at once.
5. **A repair made by hand is told to Gel, not to Traces.** Gel checks on GitHub that the pull request is merged and gives it the same proof as its own. So there is one list of repairs. The pull request may be in another repository than the error.
6. **A limit can have a repair too.** The storage of 26 December ran out because one of our own jobs read it all. `REPAIRS` in `src/limits.js` names the pull request and the time from which it counts. When the limit runs out again, the line says "came back".
7. **Problems has a section Fixed,** and the first sentence counts it. On the Rows tab the newest row is on top, and a line says that a row stays after its repair.
8. **Red means that nothing has fixed it.** On the Rows tab the kind of a fixed error is green, of one being repaired yellow, and of one with nothing to fix in the code grey. Before, every error was red for 14 days, so a repair changed nothing that the owner could see.

## Options

| Option | Good | Bad |
|---|---|---|
| **One sign from Gel's list, on rows too (chosen)** | One truth, with proof | A repair by hand shows only after somebody tells Gel and Trace watch has run |
| A list of repairs in this repository | Shown at once | A second list that disagrees with Gel's, and a pull request for each line |
| Read every merged pull request and guess what it repairs | Nobody has to tell | Guesses. 42 of 43 groups that were "done" that way had no repair |
| Hide rows of repaired errors | A shorter list | The page would no longer show what happened |

## Consequences

- An error that nobody told Gel about stays "not fixed yet" until it has been silent for a day. That is the safe mistake.
- The Rows tab reads the rows of 14 days once more for each load.
