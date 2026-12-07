import type { Side } from '../lib/types';

export function pct(k: number, n: number): string {
  if (!n) return '0%';
  return `${Math.round((100 * k) / n)}%`;
}

export function sideWord(side: Side, title = false): string {
  const w = side === 1 ? 'defense' : 'attack';
  return title ? w[0].toUpperCase() + w.slice(1) : w;
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}
