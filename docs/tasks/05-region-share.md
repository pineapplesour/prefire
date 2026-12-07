# Task 05: region-level share for a utility finding

Read `.junie/guidelines.md` and `docs/DATA.md` (tables `castRegion`, `agentRounds`) first.

## Why
A player often casts the same setup from neighbouring callouts (for example "C Site" in some rounds, "C Bend" in others), so a
callout-level finding understates how predictable the setup is. Coaches also think in sides of the map: "their Vyse sets up C".

## What
In a new pure module `web/src/lib/region.ts`:

```ts
export interface RegionShare { region: string; rounds: number; of: number; callouts: { name: string; rounds: number }[] }
export function regionShare(team: TeamData, meta: Meta, f: Filters, player: string, ability: string, region: string): RegionShare | null
```
- `player` is the player id (`team.players[i].id`), `ability` is the ability id (`meta.abilities` key), `region` a callout super region (`meta.maps[map].callouts[i].super`).
- `rounds`: rounds in which the player cast the ability from that region (sum of `castRegion` rows), for the map, side and events in `f`.
- `of`: rounds the player played the ability's agent (`agentRounds`) for the same map, side and events. Cap `rounds` at `of`.
- `callouts`: the callouts of that region where the player cast it, from `castAny`, most rounds first, max 4.
- Return `null` when the map, player or ability is unknown or `of === 0`. Rows missing from older data files (`castRegion` undefined) mean no rounds.

Tests in `web/src/lib/region.test.ts` with a small synthetic team: event and side filtering, the cap, the callout ranking, unknown inputs, missing `castRegion`.

## Scope
Only `web/src/lib/region.ts` and `web/src/lib/region.test.ts`.

## Done when
`npm test` and `npx tsc -p tsconfig.app.json --noEmit` pass in `web/`. Do not build into `dist/`.
