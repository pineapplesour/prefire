# Task 01: query library (`web/src/lib/query.ts`)

Implement the pure functions the UI uses to turn one team's aggregate file into heat maps and findings.
Types are in `web/src/lib/types.ts`; the data format is in `docs/DATA.md`. Do not change `types.ts` except to
add new exported types. No React or DOM imports.

## Functions to export

```ts
// 95% Wilson score interval for k successes out of n. Returns [0, 0] when n = 0.
export function wilson(k: number, n: number): [number, number];

// "61 of 68 rounds (90%)". Rounds the percentage to an integer.
export function share(k: number, n: number, unit?: string): string;

// Index lookups for the current filters. Returns null when the team never played the map.
export interface Scope { map: number; side: Side; event: (i: number) => boolean; player: (i: number) => boolean; bucket: (b: number) => boolean; }
export function makeScope(team: TeamData, f: Filters): Scope | null;

// Rounds played and won on the map and side, respecting the event filter.
export function roundsPlayed(team: TeamData, f: Filters): { rounds: number; won: number; maps: number };

// Cast counts per cell of the meta.grid x meta.grid grid, filtered by event, player, bucket,
// category (via meta.abilities[id].category) and ability.
export function utilityHeat(team: TeamData, meta: Meta, f: Filters): Float32Array;

export interface UtilityFinding {
  player: number; playerName: string;
  ability: string; abilityName: string; agent: string | null; category: Category;
  callout: number; calloutName: string; u: number; v: number;   // callout position on the minimap
  rounds: number;        // rounds with a cast from this callout (castAny)
  of: number;            // rounds the player played the ability's agent on this map and side (agentRounds)
  byBucket: number[];    // castRounds summed per bucket for this player, ability and callout (length = meta.buckets.length)
}
// Top recurring utility spots. Only pairs with `of >= minRounds` (default 8). Sort by category order
// (meta.categories), then by rounds / of descending, then by rounds. At most 2 callouts per player+ability.
// Respect the filters (event, player, category, ability; buckets do not apply here). Default limit 8.
export function utilityFindings(team: TeamData, meta: Meta, f: Filters, opts?: { minRounds?: number; limit?: number }): UtilityFinding[];

// Whole-team position samples for one time bucket on the meta.presenceGrid grid.
export function presenceHeat(team: TeamData, meta: Meta, f: Filters, bucket: number): Float32Array;

export interface OpPhase { phase: number; label: string; rounds: number; forward: number; top: { callout: number; name: string; rounds: number }[] }
export interface OpPlayer {
  player: number; playerName: string;
  opRounds: number; rounds: number;          // rounds holding the Operator / rounds played on this map and side
  openingKills: number; kills: number;        // opOpen and opKills totals
  phases: OpPhase[];                          // one per meta.opPhases entry; top = 3 callouts by rounds (opPhase)
  mainAgent: string | null;                   // agent with most agentRounds in scope
}
// Every player who held the Operator at least once in scope, sorted by opRounds descending.
export function operatorProfile(team: TeamData, meta: Meta, f: Filters): OpPlayer[];

// Operator holder position samples per cell (meta.grid), optionally for one player, filtered by bucket.
export function operatorHeat(team: TeamData, meta: Meta, f: Filters, player?: number): Float32Array;

// Rounds by number of Operators bought: { none, one, twoPlus }.
export function opHolders(team: TeamData, f: Filters): { none: number; one: number; twoPlus: number };
```

## Tests (`web/src/lib/query.test.ts`)
Build a tiny synthetic `TeamData` and `Meta` by hand (two events, two maps, three players, a 4x4 grid) and test:
event and player filters, `of` uses the ability's agent rounds, `minRounds`, sorting and the 2-callout cap,
`operatorProfile` phases and sort order, `wilson(0, 0)`, `wilson(5, 10)` against known values, and `share` text.
