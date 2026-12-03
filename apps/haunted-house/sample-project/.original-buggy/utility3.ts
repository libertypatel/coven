/**
 * utility3.ts - Finds the maximum value in an array
 * PLANTED BUG: Uses wrong comparison operator (< instead of >)
 */

export function findMaxValue(numbers: number[]): number {
  if (!Array.isArray(numbers) || numbers.length === 0) {
    throw new Error('Array must be non-empty');
  }
  
  let max = numbers[0];
  
  for (let i = 1; i < numbers.length; i++) {
    // BUG: This should be > but is <
    if (numbers[i] < max) {
      max = numbers[i];
    }
  }
  
  return max;
}
