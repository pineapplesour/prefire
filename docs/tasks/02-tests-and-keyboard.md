# Task 02: tests for counter/setup + keyboard pass

Read `.junie/guidelines.md` first.

## Scope (only these files may change)
- `web/src/lib/counter.test.ts` (new)
- `web/src/lib/setup.test.ts` (new)
- `web/src/ui/Clock.tsx`, `web/src/ui/TeamPicker.tsx` (keyboard only)

## 1. Tests
Write Vitest tests with small synthetic `TeamData` / `Meta` objects (see `query.test.ts` for the fixture style).

`clearOptions(us, meta, mapName, limit)` in `counter.ts`:
- only abilities that have a `clears` verb in `meta.abilities` are returned
- only attack-side rows count; denominator is the player's agent rounds on that map; rows with `of < 4` are dropped
- sorted by rate, limited to `limit`
- unknown map returns `[]`

`setupSpots(team, meta, filters, bucket, limit)` in `setup.ts`:
- filters by map, side, bucket, events and players
- `rounds` of a spot is the max over players (not the sum)
- players inside a spot are sorted by rounds, spots sorted by rounds, limited

## 2. Keyboard
- `Clock.tsx`: the bucket track must work with Left/Right arrow keys (move one bucket, wrap is not needed) and expose `role="radiogroup"` / `aria-checked` on ticks.
- `TeamPicker.tsx`: Escape closes the sheet. Enter in the search box picks the first result.

## Done when
- `npm test` passes, `npx tsc -p tsconfig.app.json --noEmit` passes, `npm run build` passes (run inside `web/`).
- No `any`, no em dash, no new dependencies.
