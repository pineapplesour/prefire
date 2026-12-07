// Anti-strat suggestions: Cloud9 utility that can deal with placed utility, as Cloud9 already uses it on this map,
// counted by rounds in which it was cast from the same part of the map (super region: A, B, C, Mid) as the opponent's setup.
import type { Meta, TeamData } from './types';

export interface ClearOption {
  playerName: string;
  ability: string;
  abilityName: string;
  verb: string;      // "destroys", "spots", "suppresses"
  rounds: number;    // attack rounds on this map in which the player cast it from a callout in `region`
  of: number;        // attack rounds the player played the ability's agent on this map
}

/**
 * Cloud9's own utility that can destroy, spot or suppress a setup in `region` of `mapName`, attack side.
 * Ranked by how reliably Cloud9 already casts it there. Pass `region = null` to count casts anywhere on the map.
 * `allow` filters by verb before ranking and limiting (for example drop "destroys" against utility that cannot be destroyed).
 */
export function clearOptions(
  us: TeamData, meta: Meta, mapName: string, region: string | null, limit = 3,
  allow: (verb: string) => boolean = () => true,
): ClearOption[] {
  const mi = us.maps.indexOf(mapName);
  if (mi < 0) return [];
  const used = new Map<string, number>();
  const rows = region === null ? us.abilityRounds.map(([e, m, s, p, a, n]) => [e, m, s, p, a, null, n] as const) : (us.castRegion ?? []);
  for (const [, m, side, p, a, rg, n] of rows) {
    if (m !== mi || side !== 0) continue;
    const id = us.abilities[a];
    const verb = meta.abilities[id]?.clears;
    if (!verb || !allow(verb)) continue;
    if (region !== null && rg !== region) continue;
    const key = `${p}|${id}`;
    used.set(key, (used.get(key) ?? 0) + n);
  }
  const agentRounds = new Map<string, number>();
  for (const [, m, side, p, agent, n] of us.agentRounds) {
    if (m !== mi || side !== 0) continue;
    const key = `${p}|${agent}`;
    agentRounds.set(key, (agentRounds.get(key) ?? 0) + n);
  }
  const out: ClearOption[] = [];
  for (const [key, rounds] of used) {
    const [p, id] = key.split('|');
    const info = meta.abilities[id];
    const of = agentRounds.get(`${p}|${info.agent}`) ?? 0;
    if (of < 4) continue;
    out.push({
      playerName: us.players[Number(p)].name,
      ability: id,
      abilityName: info.name,
      verb: info.clears ?? 'clears',
      rounds: Math.min(rounds, of), // agent swaps inside an event can leave a few casts outside agentRounds
      of,
    });
  }
  out.sort((a, b) => b.rounds / b.of - a.rounds / a.of || b.of - a.of);
  return out.slice(0, limit);
}
