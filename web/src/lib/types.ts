// Types for the aggregate JSON written by pipeline/aggregate.py. See docs/DATA.md.

export type Side = 0 | 1; // 0 = attacker, 1 = defender
export type Category = 'placeable' | 'recon' | 'smoke' | 'stall' | 'flash' | 'other';

export interface Callout {
  name: string;
  super: string;
  u: number;
  v: number;
}

export interface MapMeta {
  callouts: Callout[];
  cellCallout: number[];
  attackerShare: (number | null)[];
  /** Grid cells (meta.grid) that count as forward for a defender. */
  forward?: number[];
  image: string;
}

export interface AbilityMeta {
  name: string;
  agent: string | null;
  slot: string | null;
  category: Category;
  clears: string | null;
}

export interface TeamSummary {
  id: string;
  name: string;
  games: number;
  lastDate: string;
  circuits: string[];
  events: string[];
  maps: string[];
}

export interface Meta {
  built: string;
  source: string;
  games: number;
  rounds: number;
  dateRange: [string, string];
  grid: number;
  presenceGrid: number;
  aggressiveShare: number;
  forwardMinSamples?: number;
  buckets: string[];
  opPhases: string[];
  teams: TeamSummary[];
  maps: Record<string, MapMeta>;
  abilities: Record<string, AbilityMeta>;
  agents: Record<string, string>;
  categories: Category[];
}

export interface Player {
  id: string;
  name: string;
  agents: Record<string, number>;
}

// Row tuples. Indices refer to TeamData.events / maps / players / abilities.
export type RoundsRow = [event: number, map: number, side: Side, rounds: number, won: number];
export type GamesRow = [event: number, map: number, games: number];
export type PlayerRoundsRow = [event: number, map: number, side: Side, player: number, rounds: number];
export type AgentRoundsRow = [event: number, map: number, side: Side, player: number, agent: string, rounds: number];
export type CastRow = [event: number, map: number, side: Side, player: number, ability: number, bucket: number, cell: number, casts: number];
export type CastRoundsRow = [event: number, map: number, side: Side, player: number, ability: number, bucket: number, callout: number, rounds: number];
export type CastAnyRow = [event: number, map: number, side: Side, player: number, ability: number, callout: number, rounds: number];
export type AbilityRoundsRow = [event: number, map: number, side: Side, player: number, ability: number, rounds: number];
export type AimRow = [map: number, side: Side, ability: number, cell: number, du: number, dv: number, n: number];
export type PresRow = [event: number, map: number, side: Side, bucket: number, cell: number, samples: number];
export type PresRoundsRow = [event: number, map: number, side: Side, player: number, bucket: number, callout: number, rounds: number];
export type OpRow = [event: number, map: number, side: Side, player: number, rounds: number];
export type OpHoldersRow = [event: number, map: number, side: Side, holders: number, rounds: number];
export type OpPresRow = [event: number, map: number, side: Side, player: number, bucket: number, cell: number, samples: number];
export type CastRegionRow = [event: number, map: number, side: Side, player: number, ability: number, region: string, rounds: number];
export type OpPhaseRow = [event: number, map: number, side: Side, player: number, phase: number, callout: number, rounds: number];
export type OpPhaseAnyRow = [event: number, map: number, side: Side, player: number, phase: number, rounds: number];
export type OpKillsRow = [event: number, map: number, side: Side, player: number, bucket: number, callout: number, kills: number];
export type OpOpenRow = [event: number, map: number, side: Side, player: number, openingKills: number];
export type FirstRow = [event: number, map: number, side: Side, player: number, callout: number, n: number];
export type PlantRow = [event: number, map: number, site: string, bucket: number, n: number];
export type MatchRow = [date: string, event: string, map: string, opponent: string, roundsWon: number, roundsLost: number];

export interface TeamData {
  id: string;
  name: string;
  lastDate: string;
  events: string[];
  maps: string[];
  players: Player[];
  abilities: string[];
  rounds: RoundsRow[];
  games: GamesRow[];
  playerRounds: PlayerRoundsRow[];
  agentRounds: AgentRoundsRow[];
  cast: CastRow[];
  castRounds: CastRoundsRow[];
  castAny: CastAnyRow[];
  castRegion?: CastRegionRow[];
  abilityRounds: AbilityRoundsRow[];
  aim: AimRow[];
  pres: PresRow[];
  presRounds: PresRoundsRow[];
  op: OpRow[];
  opHolders: OpHoldersRow[];
  opPres: OpPresRow[];
  opPresRounds: PresRoundsRow[];
  opPhase: OpPhaseRow[];
  opPhaseAny: OpPhaseAnyRow[];
  opPhaseAgg: OpPhaseAnyRow[];
  /** Defense Operator rounds where the player was seen in a forward cell of that callout during that phase. */
  opFwd?: OpPhaseRow[];
  /** rounds the player held a big gun (operator, odin, outlaw, marshal) when barriers dropped */
  gun?: [event: number, map: number, side: Side, player: number, weapon: string, rounds: number][];
  /** consecutive Operator rounds of the team, and how many of them had a different holder than the previous one */
  opSeq?: [event: number, map: number, side: Side, rounds: number][];
  opSwitch?: [event: number, map: number, side: Side, rounds: number][];
  opKills: OpKillsRow[];
  opOpen: OpOpenRow[];
  firstKill: FirstRow[];
  firstDeath: FirstRow[];
  plant: PlantRow[];
  matches: MatchRow[];
}

/** What the coach has selected. Undefined/empty arrays mean "all". */
export interface Filters {
  map: string;
  side: Side;
  events?: string[];     // event names; empty = all
  players?: string[];    // player ids; empty = all
  buckets?: number[];    // time bucket indices; empty = all
  categories?: Category[];
  abilities?: string[];  // ability ids; empty = all
}
