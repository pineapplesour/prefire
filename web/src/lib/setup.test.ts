import { describe, expect, it } from 'vitest';
import { setupSpots } from './setup';
import type { Filters, Meta, TeamData } from './types';

const meta: Meta = {
  built: '2026-01-01', source: 'synthetic', games: 2, rounds: 20,
  dateRange: ['2026-01-01', '2026-02-01'], grid: 2, presenceGrid: 2,
  aggressiveShare: 0.6, buckets: ['buy', '0-10', '10-20'], opPhases: [], teams: [],
  maps: {
    Ascent: {
      callouts: [
        { name: 'A Main', super: 'A', u: 0.1, v: 0.2 },
        { name: 'B Main', super: 'B', u: 0.7, v: 0.8 },
        { name: 'Mid', super: 'Mid', u: 0.5, v: 0.5 },
      ],
      cellCallout: [0, 1, 2, 2], attackerShare: [null, null, null, null], image: 'Ascent.png',
    },
    Bind: {
      callouts: [{ name: 'B Site', super: 'B', u: 0.8, v: 0.9 }],
      cellCallout: [0, 0, 0, 0], attackerShare: [null, null, null, null], image: 'Bind.png',
    },
  },
  abilities: {}, agents: {}, categories: [],
};

const filters: Filters = { map: 'Ascent', side: 1 };

function fixture(): TeamData {
  return {
    id: 'team', name: 'Team', lastDate: '2026-02-01',
    events: ['First', 'Second'], maps: ['Ascent', 'Bind'],
    players: [
      { id: 'alice', name: 'Alice', agents: {} },
      { id: 'bob', name: 'Bob', agents: {} },
      { id: 'cara', name: 'Cara', agents: {} },
    ],
    abilities: [], rounds: [], games: [], playerRounds: [], agentRounds: [],
    cast: [], castRounds: [], castAny: [], abilityRounds: [], aim: [], pres: [],
    presRounds: [
      [0, 0, 1, 0, 1, 0, 3], [1, 0, 1, 0, 1, 0, 2],
      [0, 0, 1, 1, 1, 0, 4], [1, 0, 1, 1, 1, 0, 3],
      [0, 0, 1, 2, 1, 1, 6], [1, 0, 1, 2, 1, 1, 2],
      [0, 0, 1, 0, 1, 2, 2], [1, 0, 1, 0, 1, 2, 2],
      [0, 1, 1, 0, 1, 0, 15], [0, 0, 0, 0, 1, 0, 16], [0, 0, 1, 0, 2, 0, 17],
    ],
    op: [], opHolders: [], opPres: [], opPresRounds: [], opPhase: [], opPhaseAny: [],
    opPhaseAgg: [], opKills: [], opOpen: [], firstKill: [], firstDeath: [], plant: [], matches: [],
  };
}

describe('setupSpots', () => {
  it('sums each player across events, ranks players and uses the maximum for each spot', () => {
    expect(setupSpots(fixture(), meta, filters, 1)).toEqual([
      { callout: 1, name: 'B Main', u: 0.7, v: 0.8, rounds: 8, players: [{ name: 'Cara', rounds: 8 }] },
      { callout: 0, name: 'A Main', u: 0.1, v: 0.2, rounds: 7, players: [{ name: 'Bob', rounds: 7 }, { name: 'Alice', rounds: 5 }] },
      { callout: 2, name: 'Mid', u: 0.5, v: 0.5, rounds: 4, players: [{ name: 'Alice', rounds: 4 }] },
    ]);
  });

  it('filters by map, side and the requested bucket', () => {
    const team = fixture();
    expect(setupSpots(team, meta, { map: 'Bind', side: 1 }, 1)).toEqual([
      { callout: 0, name: 'B Site', u: 0.8, v: 0.9, rounds: 15, players: [{ name: 'Alice', rounds: 15 }] },
    ]);
    expect(setupSpots(team, meta, { map: 'Ascent', side: 0 }, 1)).toEqual([
      { callout: 0, name: 'A Main', u: 0.1, v: 0.2, rounds: 16, players: [{ name: 'Alice', rounds: 16 }] },
    ]);
    expect(setupSpots(team, meta, filters, 2)).toEqual([
      { callout: 0, name: 'A Main', u: 0.1, v: 0.2, rounds: 17, players: [{ name: 'Alice', rounds: 17 }] },
    ]);
    expect(setupSpots(team, meta, filters, 0)).toEqual([]);
    expect(setupSpots(team, meta, { ...filters, map: 'Haven' }, 1)).toEqual([]);
  });

  it('intersects event names and player IDs before calculating and ranking spots', () => {
    const team = fixture();
    expect(setupSpots(team, meta, { ...filters, events: ['First'] }, 1)).toEqual([
      { callout: 1, name: 'B Main', u: 0.7, v: 0.8, rounds: 6, players: [{ name: 'Cara', rounds: 6 }] },
      { callout: 0, name: 'A Main', u: 0.1, v: 0.2, rounds: 4, players: [{ name: 'Bob', rounds: 4 }, { name: 'Alice', rounds: 3 }] },
      { callout: 2, name: 'Mid', u: 0.5, v: 0.5, rounds: 2, players: [{ name: 'Alice', rounds: 2 }] },
    ]);
    expect(setupSpots(team, meta, { ...filters, events: ['First'], players: ['alice'] }, 1)).toEqual([
      { callout: 0, name: 'A Main', u: 0.1, v: 0.2, rounds: 3, players: [{ name: 'Alice', rounds: 3 }] },
      { callout: 2, name: 'Mid', u: 0.5, v: 0.5, rounds: 2, players: [{ name: 'Alice', rounds: 2 }] },
    ]);
    expect(setupSpots(team, meta, { ...filters, events: ['Second'], players: ['bob', 'cara'] }, 1)).toEqual([
      { callout: 0, name: 'A Main', u: 0.1, v: 0.2, rounds: 3, players: [{ name: 'Bob', rounds: 3 }] },
      { callout: 1, name: 'B Main', u: 0.7, v: 0.8, rounds: 2, players: [{ name: 'Cara', rounds: 2 }] },
    ]);
    expect(setupSpots(team, meta, { ...filters, players: ['bob'] }, 1)).toEqual([
      { callout: 0, name: 'A Main', u: 0.1, v: 0.2, rounds: 7, players: [{ name: 'Bob', rounds: 7 }] },
    ]);
    expect(setupSpots(team, meta, { ...filters, events: ['missing'] }, 1)).toEqual([]);
    expect(setupSpots(team, meta, { ...filters, players: ['missing'] }, 1)).toEqual([]);
    expect(setupSpots(team, meta, { ...filters, events: [], players: [] }, 1))
      .toEqual(setupSpots(team, meta, filters, 1));
  });

  it('limits spots after sorting', () => {
    const team = fixture();
    const all = setupSpots(team, meta, filters, 1);
    expect(setupSpots(team, meta, filters, 1, 2)).toEqual(all.slice(0, 2));
    expect(setupSpots(team, meta, filters, 1, 0)).toEqual([]);
  });
});