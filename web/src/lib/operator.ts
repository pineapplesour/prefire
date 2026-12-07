// Where an Operator player stands when they are forward (defense), per phase of the round.
import type { Filters, Meta, TeamData } from './types';

export interface ForwardSpot {
  callout: number;
  name: string;
  u: number;
  v: number;
  rounds: number; // Operator rounds in which the player was seen forward at this callout during the phase
}

/** Forward callouts of `player` in `phase` (0 = 0-20s, 1 = 20-40s, 2 = 40s+), most rounds first. Defense only. */
export function forwardSpots(team: TeamData, meta: Meta, f: Filters, player: number, phase: number, limit = 3): ForwardSpot[] {
  const mi = team.maps.indexOf(f.map);
  const map = meta.maps[f.map];
  if (mi < 0 || !map || f.side !== 1) return [];
  const evOk = (i: number) => !f.events?.length || f.events.includes(team.events[i]);
  const by = new Map<number, number>();
  for (const [e, m, side, p, ph, co, n] of team.opFwd ?? []) {
    if (m !== mi || side !== 1 || p !== player || ph !== phase || !evOk(e)) continue;
    by.set(co, (by.get(co) ?? 0) + n);
  }
  return [...by.entries()]
    .map(([co, rounds]) => ({ callout: co, name: map.callouts[co].name, u: map.callouts[co].u, v: map.callouts[co].v, rounds }))
    .sort((a, b) => b.rounds - a.rounds)
    .slice(0, limit);
}
