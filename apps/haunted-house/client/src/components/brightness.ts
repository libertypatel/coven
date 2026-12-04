/**
 * Complexity-based brightness scaling (Requirements 3.2, 3.3).
 * Returns a CSS brightness percentage: minScore -> 100, maxScore -> 10.
 */
export const MIN_BRIGHTNESS = 10;
export const MAX_BRIGHTNESS = 100;

export function calculateBrightness(
  complexityScore: number,
  minScore: number,
  maxScore: number
): number {
  if (minScore === maxScore) {
    return MAX_BRIGHTNESS;
  }
  const raw = (complexityScore - minScore) / (maxScore - minScore);
  const normalized = Math.min(1, Math.max(0, raw));
  return MAX_BRIGHTNESS - normalized * (MAX_BRIGHTNESS - MIN_BRIGHTNESS);
}
