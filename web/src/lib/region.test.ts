import { describe, expect, it } from 'vitest';
import { regionShare } from './region';
import type { Filters, Meta, TeamData } from './types';

const meta: Meta = {
  built: '2026-01-01', source: 'synthetic', games: 2, rounds: 20,
  dateRange: ['2026-01-01', '2026-02-01'], grid: 2, presenceGrid: 2,
  aggressiveShare: 0.6, buckets: [], opPhases: [], teams: [],
  maps: {
    Haven: {
      callouts: [
        { name: 'C Site', super: 'C', u: 0, v: 0 },
        { name: 'C Bend', super: 'C', u: 0, v: 0 },
        { name: 'C Long', super: 'C', u: 0, v: 0 },
        { name: 'C Lobby', super: 'C', u: 0, v: 0 },
        { name: 'C Link', super: 'C', u: 0, v: 0 },
        { name: 'A Site', super: 'A', u: 0, v: 0 },
      ],
      cellCallout: [], attackerShare: [], image: 'Haven.png',
    },
    Bind: {
      callouts: [{ name: 'C Site', super: 'C', u: 0, v: 0 }],
      cellCallout: [], attackerShare: [], image: 'Bind.png',
    },
  },
  abilities: {
    wall: { name: 'Wall', agent: 'vyse', slot: 'Q', category: 'placeable', clears: null },
    net: { name: 'Net', agent: 'vyse', slot: 'E', category: 'stall', clears: null },
    bolt: { name: 'Bolt', agent: 'sova', slot: 'Q', category: 'recon', clears: null },
    unused: { name: 'Unused', agent: 'vyse', slot: 'C', category: 'other', clears: null },
    unknownAgent: { name: 'Unknown', agent: null, slot: null, category: 'other', clears: null },
  },
  agents: {}, categories: [],
};

const filters: Filters = { map: 'Haven', side: 1 };

function fixture(): TeamData {
  return {
    id: 'team', name: 'Team', lastDate: '2026-02-01',
    events: ['First', 'Second'], maps: ['Haven', 'Bind'],
    players: [{ id: 'alice', name: 'Alice', agents: {} }, { id: 'bob', name: 'Bob', agents: {} }],
    abilities: ['wall', 'net', 'bolt'], rounds: [], games: [], playerRounds: [],
    agentRounds: [
      [0, 0, 1, 0, 'vyse', 12], [1, 0, 1, 0, 'vyse', 8], [0, 0, 0, 0, 'vyse', 6],
      [0, 1, 1, 0, 'vyse', 7], [0, 0, 1, 1, 'vyse', 9], [0, 0, 1, 0, 'sova', 15],
    ],
    cast: [], castRounds: [],
    castRegion: [
      [0, 0, 1, 0, 0, 'C', 8], [1, 0, 1, 0, 0, 'C', 5], [0, 0, 0, 0, 0, 'C', 4],
      [0, 1, 1, 0, 0, 'C', 6], [0, 0, 1, 1, 0, 'C', 9], [0, 0, 1, 0, 1, 'C', 10],
      [0, 0, 1, 0, 0, 'A', 3],
    ],
    castAny: [
      [0, 0, 1, 0, 0, 0, 3], [0, 0, 1, 0, 0, 1, 4], [0, 0, 1, 0, 0, 2, 1],
      [0, 0, 1, 0, 0, 3, 5], [0, 0, 1, 0, 0, 4, 2], [0, 0, 1, 0, 0, 5, 3],
      [1, 0, 1, 0, 0, 0, 4], [1, 0, 1, 0, 0, 1, 1], [1, 0, 1, 0, 0, 2, 1],
      [1, 0, 1, 0, 0, 3, 1], [1, 0, 1, 0, 0, 4, 7],
      [0, 0, 0, 0, 0, 0, 4], [0, 1, 1, 0, 0, 0, 6], [0, 0, 1, 1, 0, 0, 9],
      [0, 0, 1, 0, 1, 0, 10],
    ],
    abilityRounds: [], aim: [], pres: [], presRounds: [], op: [], opHolders: [], opPres: [],
    opPresRounds: [], opPhase: [], opPhaseAny: [], opPhaseAgg: [], opKills: [], opOpen: [],
    firstKill: [], firstDeath: [], plant: [], matches: [],
  };
}

describe('regionShare', () => {
  it('sums region rounds and ranks callouts across events, limiting them to four', () => {
    expect(regionShare(fixture(), meta, filters, 'alice', 'wall', 'C')).toEqual({
      region: 'C', rounds: 13, of: 20,
      callouts: [
        { name: 'C Link', rounds: 9 }, { name: 'C Site', rounds: 7 },
        { name: 'C Lobby', rounds: 6 }, { name: 'C Bend', rounds: 5 },
      ],
    });
  });

  it('filters map, side, event, player and ability in all counts', () => {
    const team = fixture();
    expect(regionShare(team, meta, { ...filters, events: ['First'] }, 'alice', 'wall', 'C')).toEqual({
      region: 'C', rounds: 8, of: 12,
      callouts: [
        { name: 'C Lobby', rounds: 5 }, { name: 'C Bend', rounds: 4 },
        { name: 'C Site', rounds: 3 }, { name: 'C Link', rounds: 2 },
      ],
    });
    expect(regionShare(team, meta, { ...filters, side: 0 }, 'alice', 'wall', 'C')).toEqual({
      region: 'C', rounds: 4, of: 6, callouts: [{ name: 'C Site', rounds: 4 }],
    });
    expect(regionShare(team, meta, { map: 'Bind', side: 1 }, 'alice', 'wall', 'C')).toEqual({
      region: 'C', rounds: 6, of: 7, callouts: [{ name: 'C Site', rounds: 6 }],
    });
    expect(regionShare(team, meta, { ...filters, events: ['Second'] }, 'alice', 'wall', 'C')?.rounds).toBe(5);
    expect(regionShare(team, meta, { ...filters, events: [] }, 'alice', 'wall', 'C')?.of).toBe(20);
    expect(regionShare(team, meta, filters, 'bob', 'wall', 'C')?.rounds).toBe(9);
    expect(regionShare(team, meta, filters, 'alice', 'net', 'C')?.rounds).toBe(10);
    expect(regionShare(team, meta, filters, 'alice', 'bolt', 'C')).toEqual({ region: 'C', rounds: 0, of: 15, callouts: [] });
  });

  it('uses only map, side and events from filters', () => {
    const team = fixture();
    expect(regionShare(team, meta, {
      ...filters, players: ['bob'], abilities: ['net'], categories: ['recon'], buckets: [2],
    }, 'alice', 'wall', 'C')).toEqual(regionShare(team, meta, filters, 'alice', 'wall', 'C'));
  });

  it('caps region rounds at agent rounds without capping individual callouts', () => {
    const team = fixture();
    team.castRegion?.push([0, 0, 1, 0, 0, 'C', 20]);
    expect(regionShare(team, meta, { ...filters, events: ['First'] }, 'alice', 'wall', 'C')).toEqual({
      region: 'C', rounds: 12, of: 12,
      callouts: [
        { name: 'C Lobby', rounds: 5 }, { name: 'C Bend', rounds: 4 },
        { name: 'C Site', rounds: 3 }, { name: 'C Link', rounds: 2 },
      ],
    });
  });

  it('returns null for unknown inputs and zero agent rounds', () => {
    const team = fixture();
    expect(regionShare(team, meta, { ...filters, map: 'Unknown' }, 'alice', 'wall', 'C')).toBeNull();
    expect(regionShare({ ...team, maps: ['Haven', 'Unknown'] }, meta, { ...filters, map: 'Unknown' }, 'alice', 'wall', 'C')).toBeNull();
    expect(regionShare(team, meta, filters, 'unknown', 'wall', 'C')).toBeNull();
    expect(regionShare(team, meta, filters, 'alice', 'unknown', 'C')).toBeNull();
    expect(regionShare(team, meta, filters, 'alice', 'unknownAgent', 'C')).toBeNull();
    expect(regionShare(team, meta, { ...filters, events: ['Missing'] }, 'alice', 'wall', 'C')).toBeNull();
    expect(regionShare(team, meta, filters, 'bob', 'bolt', 'C')).toBeNull();
  });

  it('returns zero rounds for missing region data or an unused known ability', () => {
    const team = fixture();
    delete team.castRegion;
    expect(regionShare(team, meta, filters, 'alice', 'wall', 'C')).toEqual({
      region: 'C', rounds: 0, of: 20,
      callouts: [
        { name: 'C Link', rounds: 9 }, { name: 'C Site', rounds: 7 },
        { name: 'C Lobby', rounds: 6 }, { name: 'C Bend', rounds: 5 },
      ],
    });
    expect(regionShare(team, meta, filters, 'alice', 'unused', 'C')).toEqual({ region: 'C', rounds: 0, of: 20, callouts: [] });
    expect(regionShare(team, meta, filters, 'alice', 'wall', 'Mid')).toEqual({ region: 'Mid', rounds: 0, of: 20, callouts: [] });
  });
});