import { describe, expect, it } from 'vitest';
import { eventsInYear, latestYear, latestYearEvents } from './period';
import type { TeamData } from './types';

function fixture(): TeamData {
  return {
    id: 'team', name: 'Team', lastDate: '2024-01-01',
    events: ['Cross-year', 'Masters Toronto', 'Champions 2026', 'No matches'],
    maps: [], players: [], abilities: [],
    rounds: [], games: [], playerRounds: [], agentRounds: [], cast: [], castRounds: [],
    castAny: [], abilityRounds: [], aim: [], pres: [], presRounds: [], op: [],
    opHolders: [], opPres: [], opPresRounds: [], opPhase: [], opPhaseAny: [], opPhaseAgg: [],
    opKills: [], opOpen: [], firstKill: [], firstDeath: [], plant: [],
    matches: [
      ['2024-12-30', 'Cross-year', 'Ascent', 'Opponent', 13, 10],
      ['2025-06-15', 'Masters Toronto', 'Bind', 'Opponent', 13, 8],
      ['2024-08-01', 'Champions 2026', 'Bind', 'Opponent', 10, 13],
      ['2025-01-02', 'Cross-year', 'Ascent', 'Opponent', 13, 9],
      ['2025-06-16', 'Masters Toronto', 'Ascent', 'Opponent', 13, 11],
    ],
  };
}

describe('period', () => {
  it('finds the latest year from match dates regardless of their order or event names', () => {
    expect(latestYear(fixture())).toBe('2025');
  });

  it('selects events by match year in team event order, including events spanning years', () => {
    const team = fixture();
    expect(eventsInYear(team, '2025')).toEqual(['Cross-year', 'Masters Toronto']);
    expect(eventsInYear(team, '2024')).toEqual(['Cross-year', 'Champions 2026']);
    expect(eventsInYear(team, '2023')).toEqual([]);
    expect(latestYearEvents(team)).toEqual(['Cross-year', 'Masters Toronto']);
  });

  it('returns all events for the latest period when there are no matches', () => {
    const team = fixture();
    team.matches = [];
    expect(latestYear(team)).toBeNull();
    expect(eventsInYear(team, '2025')).toEqual([]);
    expect(latestYearEvents(team)).toEqual(team.events);
  });
});