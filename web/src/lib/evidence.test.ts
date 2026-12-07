import { describe, expect, it } from 'vitest';
import { evidenceText, interval, isLowSample } from './evidence';

describe('interval', () => {
  it('rounds the 95% Wilson bounds to whole percentages', () => {
    // For 15/28, Wilson center = 0.5314 and margin = 0.1733, giving 36%-70%.
    expect(interval(15, 28)).toEqual({ low: 36, high: 70 });
    expect(interval(1, 2)).toEqual({ low: 9, high: 91 });
  });

  it('handles zero successes, all successes and no rounds', () => {
    expect(interval(0, 20)).toEqual({ low: 0, high: 16 });
    expect(interval(20, 20)).toEqual({ low: 84, high: 100 });
    expect(interval(0, 0)).toEqual({ low: 0, high: 0 });
  });
});

describe('evidenceText', () => {
  it('includes the count, rounded percentage and confidence interval', () => {
    expect(evidenceText(15, 28)).toBe('15 of 28 (54%, 95% CI 36-70%)');
    expect(evidenceText(0, 20)).toBe('0 of 20 (0%, 95% CI 0-16%)');
    expect(evidenceText(20, 20)).toBe('20 of 20 (100%, 95% CI 84-100%)');
  });

  it('describes an empty sample without percentages', () => {
    expect(evidenceText(0, 0)).toBe('no rounds');
  });
});

describe('isLowSample', () => {
  it('uses 20 rounds as the inclusive threshold for a sufficient sample', () => {
    expect(isLowSample(0)).toBe(true);
    expect(isLowSample(19)).toBe(true);
    expect(isLowSample(20)).toBe(false);
    expect(isLowSample(21)).toBe(false);
  });
});