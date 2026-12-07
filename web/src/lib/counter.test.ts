import { describe, expect, it } from 'vitest';
import { clearOptions } from './counter';
import type { Meta, TeamData } from './types';

const meta: Meta = {
  built: '2026-01-01', source: 'synthetic', games: 2, rounds: 20,
  dateRange: ['2026-01-01', '2026-02-01'], grid: 2, presenceGrid: 2,
  aggressiveShare: 0.6, buckets: [], opPhases: [], teams: [], maps: {},
  abilities: {
    dart: { name: 'Recon Bolt', agent: 'sova', slot: 'E', category: 'recon', clears: 'reveals' },
    drone: { name: 'Owl Drone', agent: 'sova', slot: 'C', category: 'recon', clears: 'reveals' },
    nade: { name: 'Paint Shells', agent: 'raze', slot: 'E', category: 'other', clears: 'destroys' },
    trap: { name: 'Trapwire', agent: 'cypher', slot: 'C', category: 'placeable', clears: null },
  },
  agents: { sova: 'Sova', raze: 'Raze', cypher: 'Cypher' },
  categories: ['recon', 'placeable', 'other'],
};

function fixture(): TeamData {
  return {
    id: 'team', name: 'Team', lastDate: '2026-02-01',
    events: ['First', 'Second'], maps: ['Ascent', 'Bind'],
    players: [
      { id: 'alice', name: 'Alice', agents: { sova: 8, cypher: 40 } },
      { id: 'bob', name: 'Bob', agents: { raze: 5, cypher: 5 } },
      { id: 'cara', name: 'Cara', agents: { sova: 3 } },
      { id: 'dan', name: 'Dan', agents: { sova: 4 } },
      { id: 'eve', name: 'Eve', agents: { raze: 10 } },
    ],
    abilities: ['dart', 'drone', 'nade', 'trap', 'unknown'],
    rounds: [], games: [], playerRounds: [],
    agentRounds: [
      [0, 0, 0, 0, 'sova', 4], [1, 0, 0, 0, 'sova', 4],
      [0, 0, 0, 0, 'cypher', 40], [0, 0, 1, 0, 'sova', 20], [0, 1, 0, 0, 'sova', 5],
      [0, 0, 0, 1, 'raze', 5], [0, 0, 0, 1, 'cypher', 5],
      [0, 0, 0, 2, 'sova', 3], [0, 0, 1, 2, 'sova', 20], [0, 1, 0, 2, 'sova', 20],
      [0, 0, 0, 3, 'sova', 4], [0, 0, 0, 4, 'raze', 10],
    ],
    cast: [], castRounds: [], castAny: [],
    abilityRounds: [
      [0, 0, 0, 3, 0, 3],
      [0, 0, 0, 0, 0, 2], [1, 0, 0, 0, 0, 4], [0, 0, 0, 0, 1, 3],
      [0, 0, 0, 1, 2, 4], [0, 0, 0, 1, 3, 5], [0, 0, 0, 1, 4, 5],
      [0, 0, 0, 2, 0, 3], [0, 0, 0, 4, 0, 4],
      [0, 0, 1, 0, 0, 20], [0, 1, 0, 0, 0, 4],
    ],
    aim: [], pres: [], presRounds: [], op: [], opHolders: [], opPres: [],
    opPresRounds: [], opPhase: [], opPhaseAny: [], opPhaseAgg: [], opKills: [], opOpen: [],
    firstKill: [], firstDeath: [], plant: [], matches: [],
  };
}

describe('clearOptions by region', () => {
  it('counts only rounds cast from the target region', () => {
    const team = { ...fixture(), castRegion: [[0, 0, 0, 0, 0, 'C', 2], [1, 0, 0, 0, 0, 'A', 4], [0, 0, 0, 4, 2, 'C', 7]] } as TeamData;
    expect(clearOptions(team, meta, 'Ascent', 'C', 10).map((o) => [o.playerName, o.abilityName, o.rounds, o.of])).toEqual([
      ['Eve', 'Paint Shells', 7, 10],
      ['Alice', 'Recon Bolt', 2, 8],
    ]);
    expect(clearOptions(team, meta, 'Ascent', 'B', 10)).toEqual([]);
  });
  it('filters verbs before limiting, so a spotter is not cut off by destroyers', () => {
    const team = { ...fixture(), castRegion: [[0, 0, 0, 4, 2, 'C', 9], [0, 0, 0, 0, 1, 'C', 1]] } as TeamData;
    expect(clearOptions(team, meta, 'Ascent', 'C', 1).map((o) => o.abilityName)).toEqual(['Paint Shells']);
    expect(clearOptions(team, meta, 'Ascent', 'C', 1, (v) => v !== 'destroys').map((o) => o.abilityName)).toEqual(['Owl Drone']);
  });
});

describe('clearOptions', () => {
  it('uses only clearing abilities and attack rounds for the player, agent and map', () => {
    expect(clearOptions(fixture(), meta, 'Ascent', null, 10)).toEqual([
      { playerName: 'Bob', ability: 'nade', abilityName: 'Paint Shells', verb: 'destroys', rounds: 4, of: 5 },
      { playerName: 'Alice', ability: 'dart', abilityName: 'Recon Bolt', verb: 'reveals', rounds: 6, of: 8 },
      { playerName: 'Dan', ability: 'dart', abilityName: 'Recon Bolt', verb: 'reveals', rounds: 3, of: 4 },
      { playerName: 'Alice', ability: 'drone', abilityName: 'Owl Drone', verb: 'reveals', rounds: 3, of: 8 },
    ]);
  });

  it('sorts by rate with larger samples breaking ties and applies the limit', () => {
    const team = fixture();
    const all = clearOptions(team, meta, 'Ascent', null, 10);
    expect(all.map(({ playerName, ability }) => [playerName, ability])).toEqual([
      ['Bob', 'nade'], ['Alice', 'dart'], ['Dan', 'dart'], ['Alice', 'drone'],
    ]);
    expect(clearOptions(team, meta, 'Ascent', null, 2)).toEqual(all.slice(0, 2));
    expect(clearOptions(team, meta, 'Ascent', null)).toEqual(all.slice(0, 3));
    expect(clearOptions(team, meta, 'Ascent', null, 0)).toEqual([]);
  });

  it('selects the requested map and returns nothing for an unknown map', () => {
    const team = fixture();
    expect(clearOptions(team, meta, 'Bind', null)).toEqual([
      { playerName: 'Alice', ability: 'dart', abilityName: 'Recon Bolt', verb: 'reveals', rounds: 4, of: 5 },
    ]);
    expect(clearOptions(team, meta, 'Haven', null)).toEqual([]);
  });

  it('caps used rounds at the matching agent-round denominator', () => {
    const team = fixture();
    team.abilityRounds.push([1, 0, 0, 3, 0, 3]);
    expect(clearOptions(team, meta, 'Ascent', null, 10).find((option) => option.playerName === 'Dan'))
      .toEqual({ playerName: 'Dan', ability: 'dart', abilityName: 'Recon Bolt', verb: 'reveals', rounds: 4, of: 4 });
  });
});