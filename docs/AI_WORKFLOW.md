# How Prefire was built with Junie

This is the "AI workflow" story for the bonus prize. It is short on purpose: what was delegated, how, and what was checked.

## The split

| Part | Who wrote it | Why |
| --- | --- | --- |
| GRID feed parsing (`pipeline/extract.py`, `aggregate.py`) | Me, by hand | The feed format had to be learned by reading raw events: the round timer counts down from 100, buy-phase casts only exist in the ability supplement, rolled-back games must be dropped. That is exploration, not a spec. |
| Aggregate format (`docs/DATA.md`) | Me | Once every table was written down, the front end became a well-specified problem. |
| Query library + tests (`web/src/lib/query.ts`, `query.test.ts`) | **Junie, Task 01** | Pure functions over a documented format, easy to test with synthetic fixtures. |
| Counter/setup tests and keyboard support | **Junie, Task 02** | Same pattern, plus a scoped UI change. |
| Period filter bug fix + regression tests | **Junie, Task 03** | A reviewer found the bug; the fix was well defined. |
| Spawn filter, 95% interval helpers + tests | **Junie, Task 04** | Small pure functions with clear numeric expectations. |
| Region-level share of a setup + tests | **Junie, Task 05** | A new question over existing tables (`castRegion`, `castAny`). |
| Python pipeline unit tests | **Junie, Task 06** | The rules (buckets, names, forward cells, catalogue) were written down; tests use synthetic inputs, never GRID data. |
| Forward-angle definition, anti-strat catalogue | Me | Game knowledge: which abilities really destroy a trap, what counts as an aggressive Operator angle. |
| UI components and visual design | Me, checked with screenshots | Design needed many look-and-adjust loops at 1440 px and 390 px. |

## The loop

1. **Write the rules once.** [`.junie/guidelines.md`](../.junie/guidelines.md) (mirrored in `AGENTS.md`) says where pure logic lives, that no GRID data may be committed, no `any`, no em dashes in copy, and that every number shown to a coach carries its sample size.
2. **Write one task spec per job** in [`docs/tasks/`](tasks/): the exact function signatures, edge cases to test, which files may change, and a "Done when" list (`npm test`, type check, build).
3. **Run Junie headless** from the repo root: `junie --task "Do the task described in docs/tasks/02-tests-and-keyboard.md. Follow .junie/guidelines.md."`
4. **Read the transcript and the diff**, then run the checks myself. Transcripts are kept unedited (only ANSI colours and the home path stripped) in [`ai-workflow/`](ai-workflow/).

## What happened in each run

**Task 01 - query library.** Junie read the types, the guidelines and the spec, wrote `query.ts` (filters, utility findings, Operator profile, heat maps, Wilson interval helper) and 19 tests. It ran the tests and a strict type check on its own files. It also reported that the full project build failed on an unused variable in `App.tsx`, and left it alone because the spec did not allow edits there. That respect for scope is what made the run trustworthy. I fixed the one-line issue myself.

**Task 02 - tests and keyboard.** Junie added 8 tests for the anti-strat helper (`clearOptions`) and the position helper (`setupSpots`), arrow-key navigation with `role="radiogroup"` on the round clock, Escape to close the team picker and Enter to pick the first search result. Total: 27 tests passing. It built into a temporary directory so as not to touch my running preview, then deleted it.

**Task 03 - a real bug.** An independent review of the first version found that the "2025" button dropped every event without a year in its name, such as Masters Toronto, so Sentinels on Lotus showed 11 maps instead of 14 and my headline example said 50 of 101 instead of 66 of 137. I wrote the bug up as Task 03; Junie moved the period logic into a pure `period.ts` (year taken from match dates, not names) with regression tests for exactly that case.

**Task 04 - Junie corrected my spec.** My spec gave "15 of 28 (54%, 95% CI 36-71%)" as an example. Junie implemented the interval, tested it, and reported that the Wilson interval for 15 of 28 is 36-70%, not 36-71%. It was right: the exact bounds are 35.8% and 70.5%, which round to 36-70%. The example in the spec was mine and wrong. It also reported that its build check was blocked by a call in `App.tsx` that I was editing at the same time, instead of touching a file outside its scope.

**Task 05 - region share.** A second review pointed out that one setup often appears under two neighbouring callouts (C Site in some rounds, C Bend in others), which understates how predictable it is. Task 05 asked for `regionShare`; Junie wrote it with six tests in one run. On Sentinels' Lotus defense it lifts Zellsis' Razorvine from 66 of 137 rounds at one callout to 104 of 137 anywhere on the C side.

**Task 06 - pipeline tests.** The third review asked for tests on the Python side. Junie pulled the team-name clean-up and the forward-cell rule out of `aggregate.py` into small functions, wrote 8 standard-library `unittest` tests on synthetic inputs, and confirmed on its own that the regenerated `meta.json` was byte-for-byte identical to the previous one. It also noticed that I had unrelated edits open in the web code and left them alone.

Totals: 50 of the 55 tests were written by Junie (42 of 47 in `web/src/lib`, all 8 in `pipeline/tests`); I wrote 5 (the region-aware anti-strat test, the verb-filter test and the forward-spot tests).

**What I changed by hand after the same review.** The first "forward" rule counted one position sample in a forward cell. Position samples arrive only about every 3 s, so I required two, which filters out a single teleport or pass-through. G2's JAWGEMO on Lotus went from 14 of 28 to 11 of 28 forward rounds at 0-20 s (and 4 of 26 at 20-40 s). The headline example in this write-up got weaker, and more honest.

## What I checked after each run

- `npm test`, `tsc -p tsconfig.app.json --noEmit`, `npm run build`.
- That no file outside the allowed list changed (`git status`).
- That the numbers on screen still matched a hand count from the aggregate JSON for one case. The first hand count (Zellsis Razorvine, 50 of 101) used the same faulty period definition as the app, so it agreed with the bug. Lesson: check the definition, not only the arithmetic. After Task 03 it is 66 of 137, and the 2025 sample is 14 maps.

## Lesson

Junie was fastest where I had already written the data contract. The hours went into understanding the GRID feed; once `DATA.md` existed, each Junie task took minutes and needed only a review. One note for others: in headless mode Junie only loads `.junie/` project settings after the folder is trusted (`--trust-project`). Naming the guidelines file in the task prompt, as above, made it read them anyway.
