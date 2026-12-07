import type { Meta, TeamData } from './types';

const base = import.meta.env.BASE_URL;
let metaPromise: Promise<Meta> | null = null;
const teamCache = new Map<string, Promise<TeamData>>();

export function loadMeta(): Promise<Meta> {
  metaPromise ??= fetch(`${base}data/meta.json`).then((r) => {
    if (!r.ok) throw new Error(`meta.json: ${r.status}`);
    return r.json() as Promise<Meta>;
  });
  return metaPromise;
}

export function loadTeam(id: string): Promise<TeamData> {
  let p = teamCache.get(id);
  if (!p) {
    p = fetch(`${base}data/teams/${id}.json`).then((r) => {
      if (!r.ok) throw new Error(`team ${id}: ${r.status}`);
      return (r.json() as Promise<TeamData>).then((t) => {
        // GRID has a few players without a handle ("Player 1"); say so instead of showing a fake name
        for (const pl of t.players) if (/^Player \d+$/.test(pl.name)) pl.name = `Unnamed (GRID ${pl.id})`;
        return t;
      });
    });
    teamCache.set(id, p);
  }
  return p;
}

export function mapImage(name: string): string {
  return `${base}maps/${name}.png`;
}
