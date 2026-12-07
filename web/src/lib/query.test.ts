import { describe, expect, it } from 'vitest';
import {
  makeScope,
  opHolders,
  operatorHeat,
  operatorProfile,
  presenceHeat,
  roundsPlayed,
  share,
  utilityFindings,
  utilityHeat,
  wilson,
} from './query';
import type { Filters, Meta, TeamData } from './types';

const meta: Meta = {
  built: '2026-01-01', source: 'synthetic', games: 5, rounds: 100,
  dateRange: ['2026-01-01', '2026-02-01'], grid: 4, presenceGrid: 2,
  aggressiveShare: 0.6, forwardMinSamples: 50,
  buckets: ['buy', '0-10', '10-20', '20-30'],
  opPhases: ['0-20', '20-40', '40+'],
  teams: [],
  maps: {
    Ascent: {
      callouts: [
        { name: 'A Main', super: 'A', u: 0.1, v: 0.2 },
        { name: 'A Site', super: 'A', u: 0.2, v: 0.3 },
        { name: 'Mid', super: 'Mid', u: 0.5, v: 0.5 },
        { name: 'B Main', super: 'B', u: 0.7, v: 0.8 },
        { name: 'B Site', super: 'B', u: 0.8, v: 0.9 },
      ],
      cellCallout: Array<number>(16).fill(0),
      attackerShare: Array<number | null>(16).fill(null),
      forward: [],
      image: 'Ascent.png',
    },
    Bind: {
      callouts: [{ name: 'A Site', super: 'A', u: 0.3, v: 0.4 }],
      cellCallout: Array<number>(16).fill(0),
      attackerShare: Array<number | null>(16).fill(null),
      forward: [],
      image: 'Bind.png',
    },
  },
  abilities: {
    dart: { name: 'Recon Bolt', agent: 'sova', slot: 'E', category: 'recon', clears: 'reveals' },
    trap: { name: 'Trapwire', agent: 'cypher', slot: 'C', category: 'placeable', clears: null },
  },
  agents: { sova: 'sova', cypher: 'cypher' },
  categories: ['recon', 'placeable', 'smoke', 'stall', 'flash', 'other'],
};

const filters: Filters = { map: 'Ascent', side: 1 };

function fixture(): TeamData {
  return {
    id: 'team', name: 'Team', lastDate: '2026-02-01',
    events: ['First', 'Second'], maps: ['Ascent', 'Bind'],
    players: [
      { id: 'alice', name: 'Alice', agents: { sova: 20, cypher: 12 } },
      { id: 'bob', name: 'Bob', agents: { cypher: 20 } },
      { id: 'cara', name: 'Cara', agents: { sova: 20 } },
    ],
    abilities: ['dart', 'trap'],
    rounds: [
      [0, 0, 1, 20, 12], [1, 0, 1, 20, 8],
      [0, 0, 0, 10, 4], [0, 1, 1, 30, 20],
    ],
    games: [[0, 0, 2], [1, 0, 1], [0, 1, 2]],
    playerRounds: [
      [0, 0, 1, 0, 20], [1, 0, 1, 0, 20],
      [0, 0, 1, 1, 10], [1, 0, 1, 1, 10],
      [0, 0, 1, 2, 10], [1, 0, 1, 2, 10],
      [0, 0, 0, 0, 10], [0, 1, 1, 0, 30],
    ],
    agentRounds: [
      [0, 0, 1, 0, 'sova', 10], [1, 0, 1, 0, 'sova', 10],
      [0, 0, 1, 0, 'cypher', 6], [1, 0, 1, 0, 'cypher', 6],
      [0, 0, 1, 1, 'cypher', 10], [1, 0, 1, 1, 'cypher', 10],
      [0, 0, 1, 2, 'sova', 10], [1, 0, 1, 2, 'sova', 10],
      [0, 0, 0, 0, 'sova', 100], [0, 1, 1, 0, 'sova', 100],
    ],
    cast: [
      [0, 0, 1, 0, 0, 1, 0, 2], [0, 0, 1, 0, 0, 2, 0, 3],
      [1, 0, 1, 0, 0, 1, 1, 4], [0, 0, 1, 0, 1, 1, 1, 5],
      [0, 0, 1, 1, 1, 1, 2, 6], [1, 0, 1, 2, 0, 2, 15, 7],
      [0, 0, 0, 0, 0, 1, 0, 100], [0, 1, 1, 0, 0, 1, 0, 200],
    ],
    castAny: [
      [0, 0, 1, 0, 0, 0, 6], [1, 0, 1, 0, 0, 0, 6],
      [0, 0, 1, 0, 0, 1, 5], [1, 0, 1, 0, 0, 1, 5],
      [0, 0, 1, 0, 0, 2, 4], [1, 0, 1, 0, 0, 2, 4],
      [0, 0, 1, 2, 0, 1, 7], [1, 0, 1, 2, 0, 1, 7],
      [0, 0, 1, 2, 0, 2, 5], [1, 0, 1, 2, 0, 2, 6],
      [0, 0, 1, 0, 1, 3, 6], [1, 0, 1, 0, 1, 3, 5],
      [0, 0, 1, 1, 1, 4, 6], [1, 0, 1, 1, 1, 4, 6],
      [0, 0, 1, 1, 1, 3, 5], [1, 0, 1, 1, 1, 3, 5],
      [0, 0, 0, 0, 0, 0, 90], [0, 1, 1, 0, 0, 0, 90],
    ],
    castRounds: [
      [0, 0, 1, 0, 0, 1, 0, 5], [1, 0, 1, 0, 0, 1, 0, 4],
      [0, 0, 1, 0, 0, 2, 0, 3], [1, 0, 1, 0, 0, 2, 0, 2],
      [0, 0, 1, 0, 0, 1, 1, 5], [0, 0, 1, 2, 0, 1, 1, 7],
      [0, 0, 0, 0, 0, 1, 0, 90], [0, 1, 1, 0, 0, 1, 0, 90],
    ],
    castRegion: [], abilityRounds: [],
    aim: [],
    pres: [
      [0, 0, 1, 1, 0, 3], [1, 0, 1, 1, 0, 4], [0, 0, 1, 1, 3, 5],
      [0, 0, 1, 2, 1, 6], [0, 0, 0, 1, 0, 100], [0, 1, 1, 1, 0, 200],
    ],
    presRounds: [],
    op: [
      [0, 0, 1, 0, 3], [1, 0, 1, 0, 2], [0, 0, 1, 1, 4],
      [1, 0, 1, 1, 4], [1, 0, 1, 2, 1],
      [0, 0, 0, 0, 50], [0, 1, 1, 0, 60],
    ],
    opHolders: [
      [0, 0, 1, 0, 10], [1, 0, 1, 0, 9], [0, 0, 1, 1, 7],
      [1, 0, 1, 1, 8], [0, 0, 1, 2, 3], [1, 0, 1, 3, 3],
      [0, 0, 0, 0, 100], [0, 1, 1, 2, 200],
    ],
    opPres: [
      [0, 0, 1, 0, 1, 0, 2], [1, 0, 1, 0, 1, 0, 3],
      [0, 0, 1, 1, 1, 1, 4], [0, 0, 1, 1, 2, 1, 5],
      [1, 0, 1, 2, 2, 15, 6], [0, 0, 0, 0, 1, 0, 100],
      [0, 1, 1, 0, 1, 0, 200],
    ],
    opPresRounds: [],
    opPhase: [
      [0, 0, 1, 0, 0, 0, 2], [1, 0, 1, 0, 0, 0, 1],
      [0, 0, 1, 0, 0, 1, 2], [0, 0, 1, 0, 0, 2, 1],
      [0, 0, 1, 0, 0, 3, 1], [1, 0, 1, 0, 0, 3, 1],
      [0, 0, 1, 0, 1, 4, 1], [0, 0, 0, 0, 0, 0, 90],
      [0, 1, 1, 0, 0, 0, 90],
    ],
    opPhaseAny: [
      [0, 0, 1, 0, 0, 2], [1, 0, 1, 0, 0, 1],
      [0, 0, 1, 0, 1, 1], [0, 0, 0, 0, 0, 90],
    ],
    opPhaseAgg: [[0, 0, 1, 0, 0, 1], [1, 0, 1, 0, 0, 1], [0, 1, 1, 0, 0, 90]],
    opFwd: [],
    opKills: [
      [0, 0, 1, 0, 1, 0, 2], [1, 0, 1, 0, 2, 1, 3],
      [0, 0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0, 90],
    ],
    opOpen: [[0, 0, 1, 0, 1], [1, 0, 1, 0, 2], [0, 0, 1, 1, 1], [0, 1, 1, 0, 90]],
    firstKill: [], firstDeath: [], plant: [], matches: [],
  };
}

function cells(entries: Record<number, number>, size = 16): number[] {
  const result = Array<number>(size).fill(0);
  for (const [index, value] of Object.entries(entries)) result[Number(index)] = value;
  return result;
}

describe('wilson and share', () => {
  it('calculates the 95% Wilson interval, including empty and boundary samples', () => {
    expect(wilson(0, 0)).toEqual([0, 0]);
    const [low, high] = wilson(5, 10);
    expect(low).toBeCloseTo(0.236593, 5);
    expect(high).toBeCloseTo(0.763407, 5);
    expect(wilson(0, 10)[0]).toBeCloseTo(0, 10);
    expect(wilson(10, 10)[1]).toBeCloseTo(1, 10);
  });

  it('formats the count, rounded percentage, and optional unit', () => {
    expect(share(61, 68)).toBe('61 of 68 rounds (90%)');
    expect(share(1, 3, 'maps')).toBe('1 of 3 maps (33%)');
    expect(share(0, 0)).toBe('0 of 0 rounds (0%)');
  });
});

describe('makeScope and roundsPlayed', () => {
  it('resolves map, side and event/player IDs; empty selections mean all', () => {
    const team = fixture();
    const scope = makeScope(team, { ...filters, events: ['Second'], players: ['alice', 'cara'], buckets: [0, 2] });
    expect(scope).not.toBeNull();
    expect(scope?.map).toBe(0);
    expect(scope?.side).toBe(1);
    expect([scope?.event(0), scope?.event(1)]).toEqual([false, true]);
    expect([scope?.player(0), scope?.player(1), scope?.player(2)]).toEqual([true, false, true]);
    expect([scope?.bucket(0), scope?.bucket(1), scope?.bucket(2)]).toEqual([true, false, true]);
    const all = makeScope(team, { ...filters, events: [], players: [], buckets: [] });
    expect([all?.event(0), all?.event(1), all?.player(0), all?.player(2), all?.bucket(0)]).toEqual([true, true, true, true, true]);
    const missingIds = makeScope(team, { ...filters, events: ['unknown'], players: ['unknown'] });
    expect([missingIds?.event(0), missingIds?.player(0)]).toEqual([false, false]);
    expect(makeScope(team, { ...filters, map: 'Haven' })).toBeNull();
    expect(makeScope(team, { map: 'Bind', side: 0 })?.map).toBe(1);
  });

  it('sums map/side rounds and event-filtered games, not player or bucket filters', () => {
    const team = fixture();
    expect(roundsPlayed(team, filters)).toEqual({ rounds: 40, won: 20, maps: 3 });
    expect(roundsPlayed(team, { ...filters, events: ['First'], players: ['bob'], buckets: [2] }))
      .toEqual({ rounds: 20, won: 12, maps: 2 });
    expect(roundsPlayed(team, { map: 'Ascent', side: 0 })).toEqual({ rounds: 10, won: 4, maps: 3 });
    expect(roundsPlayed(team, { ...filters, events: ['missing'] })).toEqual({ rounds: 0, won: 0, maps: 0 });
    expect(roundsPlayed(team, { ...filters, map: 'Haven' })).toEqual({ rounds: 0, won: 0, maps: 0 });
  });
});

describe('utilityHeat', () => {
  it('sums counts per cell on the utility grid and excludes other maps and sides', () => {
    const heat = utilityHeat(fixture(), meta, filters);
    expect(heat).toBeInstanceOf(Float32Array);
    expect(Array.from(heat)).toEqual(cells({ 0: 5, 1: 9, 2: 6, 15: 7 }));
    expect(Array.from(utilityHeat(fixture(), meta, { map: 'Ascent', side: 0 }))).toEqual(cells({ 0: 100 }));
  });

  it('intersects event, player, bucket, category and ability filters', () => {
    const team = fixture();
    expect(Array.from(utilityHeat(team, meta, { ...filters, events: ['First'], players: ['alice'], buckets: [1], categories: ['recon'], abilities: ['dart'] })))
      .toEqual(cells({ 0: 2 }));
    expect(Array.from(utilityHeat(team, meta, { ...filters, events: ['Second'], players: ['cara'], buckets: [2] })))
      .toEqual(cells({ 15: 7 }));
    expect(Array.from(utilityHeat(team, meta, { ...filters, categories: ['recon'] })))
      .toEqual(cells({ 0: 5, 1: 4, 15: 7 }));
    expect(Array.from(utilityHeat(team, meta, { ...filters, abilities: ['trap'] })))
      .toEqual(cells({ 1: 5, 2: 6 }));
    expect(Array.from(utilityHeat(team, meta, { ...filters, categories: ['recon'], abilities: ['trap'] }))).toEqual(cells({}));
    expect(Array.from(utilityHeat(team, meta, { ...filters, events: [], players: [], buckets: [], categories: [], abilities: [] })))
      .toEqual(cells({ 0: 5, 1: 9, 2: 6, 15: 7 }));
    expect(Array.from(utilityHeat(team, meta, { ...filters, map: 'Haven' }))).toEqual(cells({}));
  });

  it('ignores cast rows whose ability metadata is unavailable', () => {
    const team = fixture();
    team.abilities.push('unknown');
    team.cast.push([0, 0, 1, 0, 2, 1, 3, 10]);
    expect(Array.from(utilityHeat(team, meta, filters))).toEqual(cells({ 0: 5, 1: 9, 2: 6, 15: 7 }));
  });
});

describe('utilityFindings', () => {
  it('hides spawn callouts before ranking and limits unless explicitly included', () => {
    const team = fixture();
    const map = meta.maps.Ascent;
    const withSpawns: Meta = {
      ...meta,
      maps: { ...meta.maps, Ascent: { ...map, callouts: [
        ...map.callouts,
        { name: 'Attacker Spawn', super: 'Attacker Side', u: 0, v: 0 },
        { name: 'Defender Spawn', super: 'Defender Side', u: 1, v: 1 },
        { name: 'Spawn Alley', super: 'Mid', u: 0.5, v: 0.5 },
      ] } },
    };
    team.castAny = [
      [0, 0, 1, 0, 0, 5, 10], [0, 0, 1, 0, 0, 6, 9],
      [0, 0, 1, 0, 0, 0, 8], [0, 0, 1, 0, 0, 7, 7],
    ];
    const names = (opts?: Parameters<typeof utilityFindings>[3]) =>
      utilityFindings(team, withSpawns, filters, opts).map((finding) => finding.calloutName);
    expect(names()).toEqual(['A Main', 'Spawn Alley']);
    expect(names({ includeSpawns: false, limit: 1 })).toEqual(['A Main']);
    expect(names({ includeSpawns: true })).toEqual(['Attacker Spawn', 'Defender Spawn']);
  });

  it('uses castAny and the player ability-agent denominator, ranks by category and share, and caps each pair at two', () => {
    const findings = utilityFindings(fixture(), meta, filters);
    expect(findings.map(({ player, ability, callout, rounds, of }) => [player, ability, callout, rounds, of])).toEqual([
      [2, 'dart', 1, 14, 20], [0, 'dart', 0, 12, 20],
      [2, 'dart', 2, 11, 20], [0, 'dart', 1, 10, 20],
      [0, 'trap', 3, 11, 12], [1, 'trap', 4, 12, 20], [1, 'trap', 3, 10, 20],
    ]);
    expect(findings[1]).toEqual({
      player: 0, playerName: 'Alice', ability: 'dart', abilityName: 'Recon Bolt',
      agent: 'sova', category: 'recon', callout: 0, calloutName: 'A Main', u: 0.1, v: 0.2,
      rounds: 12, of: 20, byBucket: [0, 9, 5, 0],
    });
  });

  it('respects event, player, category and ability filters but ignores selected buckets', () => {
    const team = fixture();
    const f: Filters = { ...filters, events: ['First'], players: ['alice'], categories: ['recon'], abilities: ['dart'], buckets: [2] };
    const findings = utilityFindings(team, meta, f);
    expect(findings.map(({ callout, rounds, of }) => [callout, rounds, of])).toEqual([[0, 6, 10], [1, 5, 10]]);
    expect(findings[0].byBucket).toEqual([0, 5, 3, 0]);
    expect(utilityFindings(team, meta, { ...f, categories: ['placeable'] })).toEqual([]);
    expect(utilityFindings(team, meta, { ...filters, categories: ['placeable'] }).map((finding) => finding.ability))
      .toEqual(['trap', 'trap', 'trap']);
    expect(utilityFindings(team, meta, { ...filters, abilities: ['dart'] }).map((finding) => finding.ability))
      .toEqual(['dart', 'dart', 'dart', 'dart']);
    expect(utilityFindings(team, meta, { ...filters, events: ['missing'] })).toEqual([]);
    expect(utilityFindings(team, meta, { ...filters, players: ['missing'] })).toEqual([]);
    expect(utilityFindings(team, meta, { ...filters, map: 'Haven' })).toEqual([]);
    expect(utilityFindings(team, meta, { ...filters, events: [], players: [], categories: [], abilities: [] }))
      .toEqual(utilityFindings(team, meta, filters));
  });

  it('applies the inclusive default and custom minimum, including zero and a zero limit', () => {
    const team = fixture();
    const f: Filters = { ...filters, events: ['First'], players: ['alice'], abilities: ['trap'] };
    expect(utilityFindings(team, meta, f)).toEqual([]);
    expect(utilityFindings(team, meta, f, { minRounds: 6 }).map(({ rounds, of }) => [rounds, of])).toEqual([[6, 6]]);
    expect(utilityFindings(team, meta, f, { minRounds: 7 })).toEqual([]);
    expect(utilityFindings(team, meta, filters, { minRounds: 0, limit: 0 })).toEqual([]);
    expect(utilityFindings(team, meta, filters, { limit: 2 })).toHaveLength(2);
    team.agentRounds[0][5] = 8;
    const atDefaultMinimum = utilityFindings(team, meta, { ...f, abilities: ['dart'] });
    expect(atDefaultMinimum.map(({ of }) => of)).toEqual([8, 8]);
  });

  it('handles unknown or missing agents and missing map metadata', () => {
    const team = fixture();
    const noAgent: Meta = { ...meta, abilities: { ...meta.abilities, dart: { ...meta.abilities.dart, agent: null } } };
    const f: Filters = { ...filters, abilities: ['dart'] };
    expect(utilityFindings(team, noAgent, f)).toEqual([]);
    const findings = utilityFindings(team, noAgent, f, { minRounds: 0 });
    expect(findings.length).toBeGreaterThan(0);
    expect(findings.every((finding) => finding.agent === null && finding.of === 0)).toBe(true);
    expect(utilityFindings(team, { ...meta, maps: {} }, filters)).toEqual([]);
  });

  it('breaks equal-rate ties by higher round count and defaults to at most eight results', () => {
    const team = fixture();
    team.agentRounds.push([0, 0, 1, 1, 'sova', 10], [0, 0, 1, 2, 'cypher', 10]);
    team.castAny = [
      [0, 0, 1, 0, 0, 0, 6], [0, 0, 1, 1, 0, 0, 3],
      [0, 0, 1, 0, 0, 1, 5], [0, 0, 1, 1, 0, 1, 4],
      [0, 0, 1, 2, 0, 0, 8], [0, 0, 1, 2, 0, 1, 7],
      [0, 0, 1, 0, 1, 0, 5], [0, 0, 1, 0, 1, 1, 4],
      [0, 0, 1, 1, 1, 0, 5], [0, 0, 1, 1, 1, 1, 4],
      [0, 0, 1, 2, 1, 0, 5], [0, 0, 1, 2, 1, 1, 4],
    ];
    const all = utilityFindings(team, meta, filters, { limit: 20 });
    expect(all).toHaveLength(12);
    const alice = all.findIndex((f) => f.player === 0 && f.ability === 'dart' && f.callout === 0);
    const bob = all.findIndex((f) => f.player === 1 && f.ability === 'dart' && f.callout === 0);
    expect(alice).toBeGreaterThanOrEqual(0);
    expect(bob).toBeGreaterThan(alice);
    expect(utilityFindings(team, meta, filters)).toEqual(all.slice(0, 8));
  });
});

describe('presenceHeat', () => {
  it('uses the presence grid, the explicit bucket and the event/map/side scope', () => {
    const team = fixture();
    const heat = presenceHeat(team, meta, filters, 1);
    expect(heat).toBeInstanceOf(Float32Array);
    expect(Array.from(heat)).toEqual(cells({ 0: 7, 3: 5 }, 4));
    expect(Array.from(presenceHeat(team, meta, { ...filters, events: ['Second'] }, 1))).toEqual(cells({ 0: 4 }, 4));
    expect(Array.from(presenceHeat(team, meta, filters, 2))).toEqual(cells({ 1: 6 }, 4));
    expect(Array.from(presenceHeat(team, meta, { ...filters, side: 0 }, 1))).toEqual(cells({ 0: 100 }, 4));
    expect(Array.from(presenceHeat(team, meta, { ...filters, map: 'Haven' }, 1))).toEqual(cells({}, 4));
    expect(Array.from(presenceHeat(team, meta, filters, 3))).toEqual(cells({}, 4));
    expect(Array.from(presenceHeat(team, meta, { ...filters, players: ['missing'], buckets: [2] }, 1)))
      .toEqual(cells({ 0: 7, 3: 5 }, 4));
  });
});

describe('operatorProfile', () => {
  it('orders holders by Operator rounds and returns phase denominators, forward rounds and top three callouts', () => {
    const profiles = operatorProfile(fixture(), meta, filters);
    expect(profiles.map(({ player, playerName, opRounds, rounds, openingKills, kills, mainAgent }) =>
      [player, playerName, opRounds, rounds, openingKills, kills, mainAgent])).toEqual([
      [1, 'Bob', 8, 20, 1, 1, 'cypher'], [0, 'Alice', 5, 40, 3, 5, 'sova'], [2, 'Cara', 1, 20, 0, 0, 'sova'],
    ]);
    expect(profiles[1].phases).toEqual([
      { phase: 0, label: '0-20', rounds: 3, forward: 2, top: [
        { callout: 0, name: 'A Main', rounds: 3 },
        expect.objectContaining({ rounds: 2 }), expect.objectContaining({ rounds: 2 }),
      ] },
      { phase: 1, label: '20-40', rounds: 1, forward: 0, top: [{ callout: 4, name: 'B Site', rounds: 1 }] },
      { phase: 2, label: '40+', rounds: 0, forward: 0, top: [] },
    ]);
    expect(profiles[1].phases[0].top.slice(1).map((entry) => [entry.callout, entry.name]).sort()).toEqual([[1, 'A Site'], [3, 'B Main']]);
    expect(profiles[0].phases).toHaveLength(meta.opPhases.length);
  });

  it('filters every total and phase by event, player, map and side', () => {
    const team = fixture();
    const profiles = operatorProfile(team, meta, { ...filters, events: ['Second'], players: ['alice'] });
    expect(profiles).toHaveLength(1);
    expect(profiles[0]).toMatchObject({ player: 0, opRounds: 2, rounds: 20, openingKills: 2, kills: 3, mainAgent: 'sova' });
    expect(profiles[0].phases[0]).toMatchObject({ phase: 0, label: '0-20', rounds: 1, forward: 1 });
    expect(profiles[0].phases[0].top).toHaveLength(2);
    expect(profiles[0].phases[0].top).toEqual(expect.arrayContaining([
      { callout: 0, name: 'A Main', rounds: 1 }, { callout: 3, name: 'B Main', rounds: 1 },
    ]));
    expect(operatorProfile(team, meta, { ...filters, players: ['missing'] })).toEqual([]);
    expect(operatorProfile(team, meta, { ...filters, events: ['missing'] })).toEqual([]);
    expect(operatorProfile(team, meta, { ...filters, map: 'Haven' })).toEqual([]);
    expect(operatorProfile(team, meta, { ...filters, events: [], players: [] })).toEqual(operatorProfile(team, meta, filters));
    expect(operatorProfile(team, meta, { ...filters, side: 0 }).map((p) => p.opRounds)).toEqual([50]);
    expect(operatorProfile(team, meta, { ...filters, buckets: [1] })).toEqual(operatorProfile(team, meta, filters));
  });

  it('returns a null main agent when a holder has no agent rounds in scope', () => {
    const team = fixture();
    team.agentRounds = team.agentRounds.filter((row) => row[3] !== 2);
    expect(operatorProfile(team, meta, { ...filters, players: ['cara'] })[0].mainAgent).toBeNull();
  });

  it('uses the main agent in the selected event and excludes players without Operator rounds', () => {
    const team = fixture();
    team.agentRounds[3][5] = 11;
    team.op = team.op.filter((row) => row[3] !== 2);
    const profiles = operatorProfile(team, meta, { ...filters, events: ['Second'] });
    expect(profiles.map((profile) => profile.player)).toEqual([1, 0]);
    expect(profiles[1].mainAgent).toBe('cypher');
  });
});

describe('operatorHeat and opHolders', () => {
  it('sums Operator positions on the utility grid with event, player and bucket filters', () => {
    const team = fixture();
    const heat = operatorHeat(team, meta, filters);
    expect(heat).toBeInstanceOf(Float32Array);
    expect(Array.from(heat)).toEqual(cells({ 0: 5, 1: 9, 15: 6 }));
    expect(Array.from(operatorHeat(team, meta, { ...filters, events: ['First'], players: ['bob'], buckets: [2] }))).toEqual(cells({ 1: 5 }));
    expect(Array.from(operatorHeat(team, meta, filters, 0))).toEqual(cells({ 0: 5 }));
    expect(Array.from(operatorHeat(team, meta, { ...filters, players: ['bob'] }, 0))).toEqual(cells({}));
    expect(Array.from(operatorHeat(team, meta, { ...filters, map: 'Haven' }))).toEqual(cells({}));
    expect(Array.from(operatorHeat(team, meta, { ...filters, side: 0 }))).toEqual(cells({ 0: 100 }));
    expect(Array.from(operatorHeat(team, meta, { ...filters, players: [], events: [], buckets: [] }))).toEqual(Array.from(heat));
  });

  it('groups zero, one and all two-or-more holders without applying player filters', () => {
    const team = fixture();
    expect(opHolders(team, filters)).toEqual({ none: 19, one: 15, twoPlus: 6 });
    expect(opHolders(team, { ...filters, events: ['First'], players: ['alice'] })).toEqual({ none: 10, one: 7, twoPlus: 3 });
    expect(opHolders(team, { ...filters, side: 0 })).toEqual({ none: 100, one: 0, twoPlus: 0 });
    expect(opHolders(team, { ...filters, events: ['missing'] })).toEqual({ none: 0, one: 0, twoPlus: 0 });
    expect(opHolders(team, { ...filters, map: 'Haven' })).toEqual({ none: 0, one: 0, twoPlus: 0 });
  });
});