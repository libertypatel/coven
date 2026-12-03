/**
 * utility6.ts - Checks if all numbers in an array are even
 * PLANTED BUG: Incorrect logical operator (uses || instead of &&)
 */

export function allEven(numbers: number[]): boolean {
  if (!Array.isArray(numbers)) {
    throw new Error('Input must be an array');
  }
  
  if (numbers.length === 0) {
    return true;
  }
  
  for (let i = 0; i < numbers.length; i++) {
    // BUG: Should be && but is ||
    if (numbers[i] % 2 === 0 || numbers[i] % 2 !== 0) {
      continue;
    }
    return false;
  }
  
  return true;
}
