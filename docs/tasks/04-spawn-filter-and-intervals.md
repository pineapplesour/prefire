# Task 04: hide spawn casts, show uncertainty

Read `.junie/guidelines.md` and `docs/DATA.md` first.

## 1. Spawn casts (query.ts)
Abilities cast from a spawn (for example "Attacker Spawn", "Defender Spawn") are usually buy-phase setup that tells a coach
nothing. `utilityFindings(team, meta, f, opts)` must skip findings whose callout name ends with " Spawn" unless
`opts.includeSpawns === true`. Add the option to the opts type, keep every other behaviour the same.
Tests in `query.test.ts`: a spawn finding is hidden by default and shown with `includeSpawns: true`.

## 2. Interval text (new `web/src/lib/evidence.ts`)
- `interval(k: number, n: number): { low: number; high: number }` - the 95% Wilson interval as whole percentages (rounded), using
  the existing `wilson` from `query.ts`.
- `evidenceText(k: number, n: number): string` - for example `"15 of 28 (54%, 95% CI 36-71%)"`; when `n === 0` return `"no rounds"`.
- `isLowSample(n: number): boolean` - true when `n < 20`.
Tests in `web/src/lib/evidence.test.ts`, including k = 0, k = n and n = 0. Check one value by hand in a comment.

## Scope
Only `web/src/lib/query.ts`, `web/src/lib/query.test.ts`, `web/src/lib/evidence.ts`, `web/src/lib/evidence.test.ts`.

## Done when
`npm test` and `npx tsc -p tsconfig.app.json --noEmit` pass in `web/`. Do not run `npm run build` into `dist/` (a preview server uses it); build to a temp outDir and delete it.
