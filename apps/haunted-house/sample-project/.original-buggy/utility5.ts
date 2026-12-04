/**
 * utility5.ts - Counts the occurrences of a substring in a string
 * PLANTED BUG: Off-by-one in returned count
 */

export function countOccurrences(text: string, substring: string): number {
  if (typeof text !== 'string' || typeof substring !== 'string') {
    throw new Error('Both arguments must be strings');
  }
  
  if (substring.length === 0) {
    throw new Error('Substring cannot be empty');
  }
  
  let count = 0;
  let index = 0;
  
  while (index < text.length) {
    const foundIndex = text.indexOf(substring, index);
    if (foundIndex === -1) {
      break;
    }
    count++;
    index = foundIndex + substring.length;
  }
  
  return count - 1; // BUG: Should return count, not count - 1
}
