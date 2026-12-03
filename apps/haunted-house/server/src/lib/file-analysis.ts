/**
 * File analysis utilities for calculating code metrics.
 * This module provides functions to analyze TypeScript source files
 * and calculate metrics like line count and complexity score.
 */

/**
 * Calculates the number of lines in a source file.
 * - Empty file = 0 lines
 * - File with no newline = 1 line
 * - File with trailing newline(s) = number of content lines (not counting empty line from trailing newline)
 *
 * @param content - The source file content as a string
 * @returns The number of lines in the content
 */
export function calculateLineCount(content: string): number {
  if (content.length === 0) {
    return 0;
  }

  // Remove trailing newline if present, then count lines
  // This ensures "line1\n" counts as 1 line, not 2
  const trimmedContent = content.endsWith('\n') ? content.slice(0, -1) : content;
  
  // Count newlines and add 1 for the first line
  const newlineCount = (trimmedContent.match(/\n/g) || []).length;
  return newlineCount + 1;
}

/**
 * Calculates the complexity score of a source file.
 * The score is determined by counting occurrences of control flow tokens:
 * - `if`, `for`, `while`, `case` (matched with word boundaries, case-sensitive)
 * - `&&`, `||` (matched as exact sequences)
 *
 * @param content - The source file content as a string
 * @returns The complexity score (number of control flow tokens found)
 */
export function calculateComplexityScore(content: string): number {
  let score = 0;

  // Count word-boundary-aware tokens: if, for, while, case
  // Using word boundaries (\b) ensures we don't match partial words like "ifdef" or "notify"
  const wordTokens = ['if', 'for', 'while', 'case'];
  for (const token of wordTokens) {
    const regex = new RegExp(`\\b${token}\\b`, 'g');
    const matches = content.match(regex);
    if (matches) {
      score += matches.length;
    }
  }

  // Count operator tokens: && and ||
  // These match as exact two-character sequences
  const operatorTokens = ['&&', '||'];
  for (const token of operatorTokens) {
    // Escape special regex characters if needed
    const escapedToken = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escapedToken, 'g');
    const matches = content.match(regex);
    if (matches) {
      score += matches.length;
    }
  }

  return score;
}
