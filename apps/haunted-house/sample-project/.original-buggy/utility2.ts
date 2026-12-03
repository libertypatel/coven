/**
 * utility2.ts - Calculates the factorial of a number
 */

export function calculateFactorial(n: number): number {
  if (typeof n !== 'number' || n < 0) {
    throw new Error('Factorial input must be a non-negative number');
  }
  
  if (n === 0 || n === 1) {
    return 1;
  }
  
  let result = 1;
  for (let i = 2; i <= n; i++) {
    result *= i;
  }
  
  return result;
}
