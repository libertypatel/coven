/**
 * utility4.ts - Reverses a string
 */

export function reverseString(str: string): string {
  if (typeof str !== 'string') {
    throw new Error('Input must be a string');
  }
  
  return str.split('').reverse().join('');
}

export function isPalindrome(str: string): boolean {
  const cleaned = str.toLowerCase().replace(/\s+/g, '');
  
  if (cleaned.length === 0) {
    return true;
  }
  
  return cleaned === reverseString(cleaned);
}
