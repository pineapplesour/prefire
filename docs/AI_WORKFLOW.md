# How Prefire was built with Junie

This is the "AI workflow" story for the bonus prize. It is short on purpose: what was delegated, how, and what was checked.

## The split

| Part | Who wrote it | Why |
| --- | --- | --- |
| GRID feed parsing (`pipeline/extract.py`, `aggregate.py`) | Me, by hand | The feed format had to be learned by reading raw events: the round timer counts down from 100, buy-phase casts only exist in the ability supplement, rolled-back games must be dropped. That is exploration, not a spec. |
| Aggregate format (`docs/DATA.md`) | Me | Once every table was written down, the front end became a well-specified problem. |
| Query library + tests (`web/src/lib/query.ts`, `query.test.ts`) | **Junie, Task 01** | Pure functions over a documented format, easy to test with synthetic fixtures. |
| Counter/setup tests and keyboard support | **Junie, Task 02** | Same pattern, plus a scoped UI change. |
| UI components and visual design | Me, checked with screenshots | Design needed many look-and-adjust loops at 1440 px and 390 px. |

## The loop

1. **Write the rules once.** [`.junie/guidelines.md`](../.junie/guidelines.md) (mirrored in `AGENTS.md`) says where pure logic lives, that no GRID data may be committed, no `any`, no em dashes in copy, and that every number shown to a coach carries its sample size.
2. **Write one task spec per job** in [`docs/tasks/`](tasks/): the exact function signatures, edge cases to test, which files may change, and a "Done when" list (`npm test`, type check, build).
3. **Run Junie headless** from the repo root: `junie --task "Do the task described in docs/tasks/02-tests-and-keyboard.md. Follow .junie/guidelines.md."`
4. **Read the transcript and the diff**, then run the checks myself. Transcripts are kept unedited (only ANSI colours and the home path stripped) in [`ai-workflow/`](ai-workflow/).

## What happened in each run

**Task 01 - query library.** Junie read the types, the guidelines and the spec, wrote `query.ts` (filters, utility findings, Operator profile, heat maps, Wilson interval helper) and 19 tests. It ran the tests and a strict type check on its own files. It also reported that the full project build failed on an unused variable in `App.tsx`, and left it alone because the spec did not allow edits there. That respect for scope is what made the run trustworthy. I fixed the one-line issue myself.

**Task 02 - tests and keyboard.** Junie added 8 tests for the anti-strat helper (`clearOptions`) and the position helper (`setupSpots`), arrow-key navigation with `role="radiogroup"` on the round clock, Escape to close the team picker and Enter to pick the first search result. Total: 27 tests passing. It built into a temporary directory so as not to touch my running preview, then deleted it.

## What I checked after each run

- `npm test`, `tsc -p tsconfig.app.json --noEmit`, `npm run build`.
- That no file outside the allowed list changed (`git status`).
- That the numbers on screen still matched a hand count from the aggregate JSON for one case (Sentinels, Lotus, defense: Zellsis Razorvine 50 of 101 rounds).

## Lesson

Junie was fastest where I had already written the data contract. The hours went into understanding the GRID feed; once `DATA.md` existed, each Junie task took minutes and needed only a review. One note for others: in headless mode Junie only loads `.junie/` project settings after the folder is trusted (`--trust-project`). Naming the guidelines file in the task prompt, as above, made it read them anyway.
