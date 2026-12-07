// Anti-strat suggestions: which Cloud9 utility has actually been used to clear or scout, on this map.
import type { Meta, TeamData } from './types';

export interface ClearOption {
  playerName: string;
  ability: string;
  abilityName: string;
  verb: string;      // "reveals", "destroys" ...
  rounds: number;    // attack rounds on this map in which the player used it at least once
  of: number;        // attack rounds the player played the ability's agent on this map
}

/** Cloud9's own clearing / scouting utility on `mapName`, attack side, most reliably used first. */
export function clearOptions(us: TeamData, meta: Meta, mapName: string, limit = 3): ClearOption[] {
  const mi = us.maps.indexOf(mapName);
  if (mi < 0) return [];
  const used = new Map<string, number>();
  for (const [, m, side, p, a, n] of us.abilityRounds) {
    if (m !== mi || side !== 0) continue;
    const id = us.abilities[a];
    if (!meta.abilities[id]?.clears) continue;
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
      rounds: Math.min(rounds, of),
      of,
    });
  }
  out.sort((a, b) => b.rounds / b.of - a.rounds / a.of || b.of - a.of);
  return out.slice(0, limit);
}
