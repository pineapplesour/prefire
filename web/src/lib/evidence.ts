import { wilson } from './query';

export function interval(k: number, n: number): { low: number; high: number } {
  const [low, high] = wilson(k, n);
  return { low: Math.round(low * 100), high: Math.round(high * 100) };
}

export function evidenceText(k: number, n: number): string {
  if (n === 0) return 'no rounds';
  const { low, high } = interval(k, n);
  return `${k} of ${n} (${Math.round(100 * k / n)}%, 95% CI ${low}-${high}%)`;
}

export function isLowSample(n: number): boolean {
  return n < 20;
}