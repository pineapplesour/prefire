import { makeScope } from './query';
import type { Filters, Meta, TeamData } from './types';

export interface RegionShare {
  region: string;
  rounds: number;
  of: number;
  callouts: { name: string; rounds: number }[];
}

export function regionShare(
  team: TeamData, meta: Meta, f: Filters, player: string, ability: string, region: string,
): RegionShare | null {
  const scope = makeScope(team, f);
  const map = meta.maps[f.map];
  const playerIndex = team.players.findIndex((p) => p.id === player);
  const abilityIndex = team.abilities.indexOf(ability);
  const agent = meta.abilities[ability]?.agent;
  if (!scope || !map || playerIndex < 0 || !agent) return null;

  let of = 0;
  for (const [event, mi, side, p, a, rounds] of team.agentRounds) {
    if (mi === scope.map && side === scope.side && scope.event(event) && p === playerIndex && a === agent) {
      of += rounds;
    }
  }
  if (of === 0) return null;

  let rounds = 0;
  const calloutRounds = new Map<number, number>();
  if (abilityIndex >= 0) {
    for (const [event, mi, side, p, a, rg, n] of team.castRegion ?? []) {
      if (mi === scope.map && side === scope.side && scope.event(event) &&
          p === playerIndex && a === abilityIndex && rg === region) rounds += n;
    }
    for (const [event, mi, side, p, a, callout, n] of team.castAny) {
      if (mi === scope.map && side === scope.side && scope.event(event) &&
          p === playerIndex && a === abilityIndex && map.callouts[callout]?.super === region) {
        calloutRounds.set(callout, (calloutRounds.get(callout) ?? 0) + n);
      }
    }
  }
  const callouts = [...calloutRounds.entries()]
    .map(([index, n]) => ({ name: map.callouts[index].name, rounds: n }))
    .sort((a, b) => b.rounds - a.rounds)
    .slice(0, 4);
  return { region, rounds: Math.min(rounds, of), of, callouts };
}