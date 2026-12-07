// Where the team usually is at a given moment of the round (callout level, with round counts).
import type { Filters, Meta, TeamData } from './types';

export interface SetupSpot {
  callout: number;
  name: string;
  u: number;
  v: number;
  rounds: number;      // rounds in which at least one player was seen there in the bucket (max over players)
  players: { name: string; rounds: number }[];
}

/** Callouts the team occupies during `bucket`, ranked by how many rounds a player was seen there. */
export function setupSpots(team: TeamData, meta: Meta, f: Filters, bucket: number, limit = 5): SetupSpot[] {
  const mi = team.maps.indexOf(f.map);
  if (mi < 0) return [];
  const evOk = (i: number) => !f.events?.length || f.events.includes(team.events[i]);
  const plOk = (i: number) => !f.players?.length || f.players.includes(team.players[i].id);
  const byCallout = new Map<number, Map<number, number>>();
  for (const [e, m, side, p, b, co, n] of team.presRounds) {
    if (m !== mi || side !== f.side || b !== bucket || !evOk(e) || !plOk(p)) continue;
    const per = byCallout.get(co) ?? new Map<number, number>();
    per.set(p, (per.get(p) ?? 0) + n);
    byCallout.set(co, per);
  }
  const map = meta.maps[f.map];
  const spots: SetupSpot[] = [];
  for (const [co, per] of byCallout) {
    const players = [...per.entries()]
      .map(([p, n]) => ({ name: team.players[p].name, rounds: n }))
      .sort((a, b) => b.rounds - a.rounds);
    const c = map.callouts[co];
    spots.push({ callout: co, name: c.name, u: c.u, v: c.v, rounds: players[0].rounds, players });
  }
  spots.sort((a, b) => b.rounds - a.rounds);
  return spots.slice(0, limit);
}
