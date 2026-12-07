import type { TeamData } from './types';

export function latestYear(team: TeamData): string | null {
  const latest = team.matches.reduce((date, [matchDate]) => matchDate > date ? matchDate : date, '');
  return latest ? latest.slice(0, 4) : null;
}

export function eventsInYear(team: TeamData, year: string): string[] {
  const events = new Set(team.matches.filter(([date]) => date.slice(0, 4) === year).map(([, event]) => event));
  return team.events.filter((event) => events.has(event));
}

export function latestYearEvents(team: TeamData): string[] {
  const year = latestYear(team);
  return year ? eventsInYear(team, year) : team.events;
}