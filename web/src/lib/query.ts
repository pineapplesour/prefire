import type { Category, Filters, Meta, Side, TeamData } from './types';

export function wilson(k: number, n: number): [number, number] {
  if (n === 0) return [0, 0];
  const z = 1.96;
  const p = k / n;
  const z2 = z * z;
  const denominator = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denominator;
  const margin = z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n)) / denominator;
  return [Math.max(0, center - margin), Math.min(1, center + margin)];
}

export function share(k: number, n: number, unit = 'rounds'): string {
  return `${k} of ${n} ${unit} (${n === 0 ? 0 : Math.round(100 * k / n)}%)`;
}

export interface Scope {
  map: number;
  side: Side;
  event: (i: number) => boolean;
  player: (i: number) => boolean;
  bucket: (b: number) => boolean;
}

export function makeScope(team: TeamData, f: Filters): Scope | null {
  const map = team.maps.indexOf(f.map);
  if (map === -1) return null;
  const events = new Set(f.events);
  const players = new Set(f.players);
  const buckets = new Set(f.buckets);
  return {
    map,
    side: f.side,
    event: (i) => events.size === 0 || events.has(team.events[i]),
    player: (i) => players.size === 0 || players.has(team.players[i]?.id),
    bucket: (b) => buckets.size === 0 || buckets.has(b),
  };
}

function inScope(scope: Scope, event: number, map: number, side: Side): boolean {
  return scope.map === map && scope.side === side && scope.event(event);
}

function abilitySelected(team: TeamData, meta: Meta, f: Filters, index: number): boolean {
  const id = team.abilities[index];
  const ability = meta.abilities[id];
  return !!ability && (!f.abilities?.length || f.abilities.includes(id)) &&
    (!f.categories?.length || f.categories.includes(ability.category));
}

export function roundsPlayed(team: TeamData, f: Filters): { rounds: number; won: number; maps: number } {
  const scope = makeScope(team, f);
  const result = { rounds: 0, won: 0, maps: 0 };
  if (!scope) return result;
  for (const [event, map, side, rounds, won] of team.rounds) {
    if (inScope(scope, event, map, side)) {
      result.rounds += rounds;
      result.won += won;
    }
  }
  for (const [event, map, games] of team.games) {
    if (map === scope.map && scope.event(event)) result.maps += games;
  }
  return result;
}

export function utilityHeat(team: TeamData, meta: Meta, f: Filters): Float32Array {
  const heat = new Float32Array(meta.grid * meta.grid);
  const scope = makeScope(team, f);
  if (!scope) return heat;
  for (const [event, map, side, player, ability, bucket, cell, casts] of team.cast) {
    if (inScope(scope, event, map, side) && scope.player(player) && scope.bucket(bucket) &&
        abilitySelected(team, meta, f, ability)) heat[cell] += casts;
  }
  return heat;
}

export interface UtilityFinding {
  player: number;
  playerName: string;
  ability: string;
  abilityName: string;
  agent: string | null;
  category: Category;
  callout: number;
  calloutName: string;
  u: number;
  v: number;
  rounds: number;
  of: number;
  byBucket: number[];
}

export function utilityFindings(
  team: TeamData, meta: Meta, f: Filters, opts?: { minRounds?: number; limit?: number; includeSpawns?: boolean },
): UtilityFinding[] {
  const scope = makeScope(team, f);
  const mapMeta = meta.maps[f.map];
  if (!scope || !mapMeta) return [];

  const agentRounds = new Map<string, number>();
  for (const [event, map, side, player, agent, rounds] of team.agentRounds) {
    if (inScope(scope, event, map, side) && scope.player(player)) {
      const key = JSON.stringify([player, agent]);
      agentRounds.set(key, (agentRounds.get(key) ?? 0) + rounds);
    }
  }

  const findings = new Map<string, UtilityFinding>();
  for (const [event, map, side, player, abilityIndex, callout, rounds] of team.castAny) {
    if (!inScope(scope, event, map, side) || !scope.player(player) ||
        !abilitySelected(team, meta, f, abilityIndex)) continue;
    const abilityId = team.abilities[abilityIndex];
    const ability = meta.abilities[abilityId];
    const location = mapMeta.callouts[callout];
    const person = team.players[player];
    if (!location || !person || (opts?.includeSpawns !== true && location.name.endsWith(' Spawn'))) continue;
    const of = ability.agent === null ? 0 : agentRounds.get(JSON.stringify([player, ability.agent])) ?? 0;
    if (of < (opts?.minRounds ?? 8)) continue;
    const key = JSON.stringify([player, abilityIndex, callout]);
    let finding = findings.get(key);
    if (!finding) {
      finding = {
        player, playerName: person.name, ability: abilityId, abilityName: ability.name,
        agent: ability.agent, category: ability.category, callout, calloutName: location.name,
        u: location.u, v: location.v, rounds: 0, of, byBucket: Array(meta.buckets.length).fill(0),
      };
      findings.set(key, finding);
    }
    finding.rounds += rounds;
  }
  for (const [event, map, side, player, ability, bucket, callout, rounds] of team.castRounds) {
    if (!inScope(scope, event, map, side) || !scope.player(player)) continue;
    const finding = findings.get(JSON.stringify([player, ability, callout]));
    if (finding && bucket >= 0 && bucket < finding.byBucket.length) finding.byBucket[bucket] += rounds;
  }

  const categoryOrder = new Map(meta.categories.map((category, index) => [category, index]));
  const sorted = [...findings.values()].sort((a, b) =>
    (categoryOrder.get(a.category) ?? meta.categories.length) - (categoryOrder.get(b.category) ?? meta.categories.length) ||
    (b.of ? b.rounds / b.of : 0) - (a.of ? a.rounds / a.of : 0) || b.rounds - a.rounds,
  );
  const perAbility = new Map<string, number>();
  const result: UtilityFinding[] = [];
  const limit = Math.max(0, opts?.limit ?? 8);
  for (const finding of sorted) {
    if (result.length >= limit) break;
    const key = JSON.stringify([finding.player, finding.ability]);
    const count = perAbility.get(key) ?? 0;
    if (count >= 2) continue;
    perAbility.set(key, count + 1);
    result.push(finding);
  }
  return result;
}

export function presenceHeat(team: TeamData, meta: Meta, f: Filters, bucket: number): Float32Array {
  const heat = new Float32Array(meta.presenceGrid * meta.presenceGrid);
  const scope = makeScope(team, f);
  if (!scope) return heat;
  for (const [event, map, side, rowBucket, cell, samples] of team.pres) {
    if (inScope(scope, event, map, side) && rowBucket === bucket) heat[cell] += samples;
  }
  return heat;
}

export interface OpPhase {
  phase: number;
  label: string;
  rounds: number;
  forward: number;
  top: { callout: number; name: string; rounds: number }[];
}

export interface OpPlayer {
  player: number;
  playerName: string;
  opRounds: number;
  rounds: number;
  openingKills: number;
  kills: number;
  phases: OpPhase[];
  mainAgent: string | null;
}

export function operatorProfile(team: TeamData, meta: Meta, f: Filters): OpPlayer[] {
  const scope = makeScope(team, f);
  if (!scope) return [];
  const players = new Map<number, OpPlayer>();
  for (const [event, map, side, player, rounds] of team.op) {
    if (!inScope(scope, event, map, side) || !scope.player(player) || !team.players[player]) continue;
    let profile = players.get(player);
    if (!profile) {
      profile = {
        player, playerName: team.players[player].name, opRounds: 0, rounds: 0, openingKills: 0, kills: 0,
        phases: meta.opPhases.map((label, phase) => ({ phase, label, rounds: 0, forward: 0, top: [] })),
        mainAgent: null,
      };
      players.set(player, profile);
    }
    profile.opRounds += rounds;
  }
  for (const [event, map, side, player, rounds] of team.playerRounds) {
    if (inScope(scope, event, map, side)) {
      const profile = players.get(player);
      if (profile) profile.rounds += rounds;
    }
  }
  const agents = new Map<number, Map<string, number>>();
  for (const [event, map, side, player, agent, rounds] of team.agentRounds) {
    if (!inScope(scope, event, map, side) || !players.has(player)) continue;
    let counts = agents.get(player);
    if (!counts) { counts = new Map(); agents.set(player, counts); }
    counts.set(agent, (counts.get(agent) ?? 0) + rounds);
  }
  for (const [player, counts] of agents) {
    let most = -1;
    for (const [agent, rounds] of counts) {
      if (rounds > most) { players.get(player)!.mainAgent = agent; most = rounds; }
    }
  }
  for (const [event, map, side, player, kills] of team.opOpen) {
    if (inScope(scope, event, map, side)) {
      const profile = players.get(player);
      if (profile) profile.openingKills += kills;
    }
  }
  for (const [event, map, side, player, , , kills] of team.opKills) {
    if (inScope(scope, event, map, side)) {
      const profile = players.get(player);
      if (profile) profile.kills += kills;
    }
  }
  for (const [event, map, side, player, phase, rounds] of team.opPhaseAny) {
    if (inScope(scope, event, map, side)) {
      const entry = players.get(player)?.phases[phase];
      if (entry) entry.rounds += rounds;
    }
  }
  for (const [event, map, side, player, phase, rounds] of team.opPhaseAgg) {
    if (inScope(scope, event, map, side)) {
      const entry = players.get(player)?.phases[phase];
      if (entry) entry.forward += rounds;
    }
  }
  const callouts = new Map<string, number>();
  for (const [event, map, side, player, phase, callout, rounds] of team.opPhase) {
    if (!inScope(scope, event, map, side) || !players.has(player)) continue;
    const key = JSON.stringify([player, phase, callout]);
    callouts.set(key, (callouts.get(key) ?? 0) + rounds);
  }
  for (const [key, rounds] of callouts) {
    const [player, phase, callout] = JSON.parse(key) as [number, number, number];
    const entry = players.get(player)?.phases[phase];
    const location = meta.maps[f.map]?.callouts[callout];
    if (entry && location) entry.top.push({ callout, name: location.name, rounds });
  }
  for (const profile of players.values()) {
    for (const phase of profile.phases) {
      phase.top.sort((a, b) => b.rounds - a.rounds);
      phase.top = phase.top.slice(0, 3);
    }
  }
  return [...players.values()].filter((profile) => profile.opRounds > 0)
    .sort((a, b) => b.opRounds - a.opRounds);
}

export function operatorHeat(team: TeamData, meta: Meta, f: Filters, player?: number): Float32Array {
  const heat = new Float32Array(meta.grid * meta.grid);
  const scope = makeScope(team, f);
  if (!scope) return heat;
  for (const [event, map, side, rowPlayer, bucket, cell, samples] of team.opPres) {
    if (inScope(scope, event, map, side) && scope.player(rowPlayer) && scope.bucket(bucket) &&
        (player === undefined || player === rowPlayer)) heat[cell] += samples;
  }
  return heat;
}

export function opHolders(team: TeamData, f: Filters): { none: number; one: number; twoPlus: number } {
  const result = { none: 0, one: 0, twoPlus: 0 };
  const scope = makeScope(team, f);
  if (!scope) return result;
  for (const [event, map, side, holders, rounds] of team.opHolders) {
    if (!inScope(scope, event, map, side)) continue;
    if (holders === 0) result.none += rounds;
    else if (holders === 1) result.one += rounds;
    else if (holders >= 2) result.twoPlus += rounds;
  }
  return result;
}