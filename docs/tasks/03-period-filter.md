# Task 03: fix the "latest year" period filter

Read `.junie/guidelines.md` first.

## Bug
`latestYearEvents` in `web/src/ui/App.tsx` takes the year from the event *name* (`/20\d\d/`). Events without a year in the name
(for example "VALORANT Masters - Masters Toronto", played in 2025) are silently dropped, so the "2025" view of Sentinels shows
11 maps instead of 14.

## Fix
- Move the logic to a new pure module `web/src/lib/period.ts`:
  - `latestYear(team: TeamData): string | null` - the year of the most recent entry in `team.matches` (column 0 is the ISO date, see `docs/DATA.md`).
  - `eventsInYear(team: TeamData, year: string): string[]` - every event in `team.events` that has at least one match in that year (by match date, not by name). Keep the order of `team.events`.
  - `latestYearEvents(team: TeamData): string[]` - `eventsInYear(team, latestYear(team))`, or all events if there are no matches.
- Use it from `App.tsx` (delete the old function there). The period button label must show the year from `latestYear`, not from the event name.
- Tests in `web/src/lib/period.test.ts` with a synthetic team: an event without a year in its name is included; an event whose matches are all in an older year is excluded; an event spanning two years is included for both; empty matches.

## Scope
Only `web/src/lib/period.ts`, `web/src/lib/period.test.ts`, `web/src/ui/App.tsx` (only the period code) may change.

## Done when
`npm test`, `npx tsc -p tsconfig.app.json --noEmit` and `npm run build` pass in `web/` (build to a temp outDir and delete it, a preview server is using `dist/`).
