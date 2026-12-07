import { describe, expect, it } from 'vitest';
import { forwardSpots } from './operator';
import type { Meta, TeamData } from './types';

const meta = {
  maps: { lotus: { callouts: [{ name: 'C Main', super: 'C', u: 0.1, v: 0.2 }, { name: 'C Mound', super: 'C', u: 0.3, v: 0.4 }] } },
} as unknown as Meta;
const team = {
  maps: ['lotus'],
  events: ['E2025', 'E2024'],
  opFwd: [
    [0, 0, 1, 2, 0, 0, 9],
    [1, 0, 1, 2, 0, 0, 1],
    [0, 0, 1, 2, 0, 1, 5],
    [0, 0, 1, 2, 1, 1, 3], // other phase
    [0, 0, 1, 3, 0, 1, 7], // other player
  ],
} as unknown as TeamData;

describe('forwardSpots', () => {
  it('ranks forward callouts of one player and phase', () => {
    const s = forwardSpots(team, meta, { map: 'lotus', side: 1 }, 2, 0);
    expect(s.map((x) => [x.name, x.rounds])).toEqual([['C Main', 10], ['C Mound', 5]]);
  });
  it('respects the event filter', () => {
    const s = forwardSpots(team, meta, { map: 'lotus', side: 1, events: ['E2025'] }, 2, 0);
    expect(s[0].rounds).toBe(9);
  });
  it('is empty on attack and on unknown maps', () => {
    expect(forwardSpots(team, meta, { map: 'lotus', side: 0 }, 2, 0)).toEqual([]);
    expect(forwardSpots(team, meta, { map: 'bind', side: 1 }, 2, 0)).toEqual([]);
  });
});
