import { describe, it, expect } from 'vitest';
import { calculateBrightness } from './brightness';

describe('calculateBrightness', () => {
  it('returns 100 for the lowest score', () => {
    expect(calculateBrightness(2, 2, 10)).toBe(100);
  });

  it('returns 10 for the highest score', () => {
    expect(calculateBrightness(10, 2, 10)).toBe(10);
  });

  it('interpolates linearly', () => {
    expect(calculateBrightness(6, 2, 10)).toBeCloseTo(55);
    expect(calculateBrightness(5, 0, 20)).toBeCloseTo(77.5);
  });

  it('returns 100 when all scores are equal', () => {
    expect(calculateBrightness(5, 5, 5)).toBe(100);
    expect(calculateBrightness(0, 0, 0)).toBe(100);
  });

  it('stays within 10..100 for out-of-range input', () => {
    expect(calculateBrightness(50, 2, 10)).toBe(10);
    expect(calculateBrightness(-5, 2, 10)).toBe(100);
  });

  it('is monotonically non-increasing in score', () => {
    let prev = Infinity;
    for (let s = 0; s <= 20; s++) {
      const b = calculateBrightness(s, 0, 20);
      expect(b).toBeLessThanOrEqual(prev);
      expect(b).toBeGreaterThanOrEqual(10);
      prev = b;
    }
  });
});
