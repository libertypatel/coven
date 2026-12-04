/**
 * mock-responses.ts
 *
 * Scripted response sequences for MockProvider, one per planted-bug file.
 *
 * Order matches the exorcism workflow:
 *   Coven.run(1) — calls Diagnoser, then Fixer, then Verifier (3 calls total):
 *     [0] Diagnoser  — explains the bug
 *     [1] Fixer      — returns the complete corrected file content
 *     [2] Verifier   — evaluates the fix (narrative agreement)
 *   Coven.vote() — calls each agent once for the vote (3 more calls):
 *     [3] Diagnoser  — votes approve
 *     [4] Fixer      — votes approve
 *     [5] Verifier   — votes approve
 *
 * Returns `null` for filenames that are not planted-bug files.
 */

const RESPONSES: Record<string, string[]> = {
  'utility3.ts': [
    // [0] Diagnoser — identifies the bug
    "I found the bug in utility3.ts. The findMaxValue function uses the wrong comparison " +
      "operator. On the loop line it reads `if (numbers[i] < max)`, but it should be " +
      "`if (numbers[i] > max)`. With `<`, the loop keeps the minimum value rather than the " +
      "maximum, so the function always returns the smallest number in the array.",

    // [1] Fixer — complete corrected source file
    `/**
 * utility3.ts - Finds the maximum value in an array
 */

export function findMaxValue(numbers: number[]): number {
  if (!Array.isArray(numbers) || numbers.length === 0) {
    throw new Error('Array must be non-empty');
  }
  
  let max = numbers[0];
  
  for (let i = 1; i < numbers.length; i++) {
    if (numbers[i] > max) {
      max = numbers[i];
    }
  }
  
  return max;
}
`,

    // [2] Verifier — evaluates the fix during the run phase
    "I reviewed the proposed fix for utility3.ts. Changing `<` to `>` in the comparison " +
      "is exactly right. The corrected function will now track and return the maximum value. " +
      "The fix is minimal and no other logic was altered.",

    // [3] Diagnoser votes
    "I approve. The single-operator change from `<` to `>` is the correct and minimal fix.",

    // [4] Fixer votes
    "I approve. The corrected file content I provided is accurate and addresses only the planted bug.",

    // [5] Verifier votes
    "I approve. Tests should pass with this fix applied.",
  ],

  'utility5.ts': [
    // [0] Diagnoser — identifies the bug
    "I found the bug in utility5.ts. The countOccurrences function has an off-by-one error " +
      "on its return statement. It returns `count - 1` instead of `count`. After the while loop " +
      "correctly accumulates every match, the final subtraction causes the result to be one less " +
      "than the actual number of occurrences, so every non-zero count is under-reported by one.",

    // [1] Fixer — complete corrected source file
    `/**
 * utility5.ts - Counts the occurrences of a substring in a string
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
  
  return count;
}
`,

    // [2] Verifier — evaluates the fix during the run phase
    "The fix for utility5.ts is correct. Removing `- 1` from the return value eliminates " +
      "the off-by-one error without touching any other logic. The fix is minimal and valid.",

    // [3] Diagnoser votes
    "I approve. Removing `- 1` from the return statement is the precise fix for the off-by-one bug.",

    // [4] Fixer votes
    "I approve. The corrected file returns `count` as intended.",

    // [5] Verifier votes
    "I approve. The tests for countOccurrences should now pass.",
  ],

  'utility6.ts': [
    // [0] Diagnoser — identifies the bug
    "I found the bug in utility6.ts. The allEven function uses `||` (OR) instead of a proper " +
      "odd-number check. The condition `numbers[i] % 2 === 0 || numbers[i] % 2 !== 0` is a " +
      "tautology — it is always true for every integer — so the loop never reaches `return false` " +
      "and the function always returns true, even when odd numbers are present.",

    // [1] Fixer — complete corrected source file
    `/**
 * utility6.ts - Checks if all numbers in an array are even
 */

export function allEven(numbers: number[]): boolean {
  if (!Array.isArray(numbers)) {
    throw new Error('Input must be an array');
  }
  
  if (numbers.length === 0) {
    return true;
  }
  
  for (let i = 0; i < numbers.length; i++) {
    if (numbers[i] % 2 !== 0) {
      return false;
    }
  }
  
  return true;
}
`,

    // [2] Verifier — evaluates the fix during the run phase
    "The fix for utility6.ts is correct. Replacing the tautological OR condition with a direct " +
      "odd-number guard (`numbers[i] % 2 !== 0`) means the function will correctly return false " +
      "as soon as an odd number is encountered. The logic is now sound.",

    // [3] Diagnoser votes
    "I approve. Replacing the tautological condition with a direct odd-number guard is the right fix.",

    // [4] Fixer votes
    "I approve. The corrected file properly checks each element and returns false for odd numbers.",

    // [5] Verifier votes
    "I approve. The allEven function will now behave correctly for all inputs.",
  ],
};

/**
 * Returns the scripted MockProvider response sequence for a given planted-bug
 * filename, or `null` if the file has no scripted responses.
 *
 * The returned array is ordered to match the exorcism workflow:
 *   - Indices 0–2: responses consumed by `Coven.run(1)` (Diagnoser, Fixer, Verifier)
 *   - Indices 3–5: responses consumed by `Coven.vote()` (one per agent, all approve)
 *
 * A fresh copy is returned on every call so callers can safely mutate it.
 *
 * @param filename - Base filename, e.g. `"utility3.ts"`.
 * @returns A fresh copy of the 6-element response array, or `null` for unknown files.
 */
export function getMockResponses(filename: string): string[] | null {
  const responses = RESPONSES[filename];
  return responses ? [...responses] : null;
}
