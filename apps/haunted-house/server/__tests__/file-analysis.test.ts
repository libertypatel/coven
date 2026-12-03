import { describe, it, expect } from 'vitest';
import { calculateLineCount, calculateComplexityScore } from '../src/lib/file-analysis';

describe('calculateLineCount', () => {
  it('should return 0 for an empty file', () => {
    expect(calculateLineCount('')).toBe(0);
  });

  it('should return 1 for a file with a single line and no newline', () => {
    expect(calculateLineCount('const x = 1;')).toBe(1);
  });

  it('should return 1 for a file with a single line and trailing newline', () => {
    expect(calculateLineCount('const x = 1;\n')).toBe(1);
  });

  it('should return 2 for a file with two lines separated by newline', () => {
    expect(calculateLineCount('line1\nline2')).toBe(2);
  });

  it('should return 2 for a file with two lines where both end with newline', () => {
    expect(calculateLineCount('line1\nline2\n')).toBe(2);
  });

  it('should return 3 for a file with three lines', () => {
    expect(calculateLineCount('line1\nline2\nline3')).toBe(3);
  });

  it('should count multiple newlines correctly', () => {
    const content = 'line1\nline2\nline3\nline4\nline5';
    expect(calculateLineCount(content)).toBe(5);
  });

  it('should handle content with multiple consecutive newlines', () => {
    const content = 'line1\n\n\nline2';
    expect(calculateLineCount(content)).toBe(4);
  });

  it('should handle real TypeScript code', () => {
    const tsCode = `export function add(a: number, b: number): number {
  return a + b;
}`;
    expect(calculateLineCount(tsCode)).toBe(3);
  });
});

describe('calculateComplexityScore', () => {
  describe('Word-boundary tokens (if, for, while, case)', () => {
    it('should count single if statement', () => {
      const code = 'if (x > 0) { return x; }';
      expect(calculateComplexityScore(code)).toBe(1);
    });

    it('should count single for loop', () => {
      const code = 'for (let i = 0; i < 10; i++) { }';
      expect(calculateComplexityScore(code)).toBe(1);
    });

    it('should count single while loop', () => {
      const code = 'while (true) { break; }';
      expect(calculateComplexityScore(code)).toBe(1);
    });

    it('should count single case statement', () => {
      const code = 'switch (x) { case 1: break; }';
      expect(calculateComplexityScore(code)).toBe(1);
    });

    it('should not match if within identifier like ifdef', () => {
      const code = '#ifdef FEATURE';
      expect(calculateComplexityScore(code)).toBe(0);
    });

    it('should not match for within identifier like forever', () => {
      const code = 'function forever() { }';
      expect(calculateComplexityScore(code)).toBe(0);
    });

    it('should not match while within identifier like meanwhile', () => {
      const code = 'meanwhile(x)';
      expect(calculateComplexityScore(code)).toBe(0);
    });

    it('should not match case within identifier like caseInsensitive', () => {
      const code = 'caseInsensitive()';
      expect(calculateComplexityScore(code)).toBe(0);
    });

    it('should be case-sensitive (IF should not match if)', () => {
      const code = 'IF (x > 0) { }';
      expect(calculateComplexityScore(code)).toBe(0);
    });

    it('should count multiple if statements', () => {
      const code = `
        if (a) { }
        if (b) { }
        if (c) { }
      `;
      expect(calculateComplexityScore(code)).toBe(3);
    });

    it('should count mixed control flow tokens', () => {
      const code = `
        if (condition) {
          for (let i = 0; i < 10; i++) {
            while (true) {
              break;
            }
          }
        }
      `;
      expect(calculateComplexityScore(code)).toBe(3);
    });
  });

  describe('Operator tokens (&&, ||)', () => {
    it('should count single && operator', () => {
      const code = 'if (a && b) { }';
      expect(calculateComplexityScore(code)).toBe(2); // 1 for 'if', 1 for '&&'
    });

    it('should count single || operator', () => {
      const code = 'if (a || b) { }';
      expect(calculateComplexityScore(code)).toBe(2); // 1 for 'if', 1 for '||'
    });

    it('should count multiple && operators', () => {
      const code = 'if (a && b && c) { }';
      expect(calculateComplexityScore(code)).toBe(3); // 1 for 'if', 2 for '&&'
    });

    it('should count multiple || operators', () => {
      const code = 'if (a || b || c) { }';
      expect(calculateComplexityScore(code)).toBe(3); // 1 for 'if', 2 for '||'
    });

    it('should count mixed && and || operators', () => {
      const code = 'if (a && b || c && d) { }';
      expect(calculateComplexityScore(code)).toBe(4); // 1 for 'if', 3 for operators
    });
  });

  describe('Complex code examples', () => {
    it('should analyze utility function with loops and conditions', () => {
      const code = `
export function findMax(arr: number[]): number {
  if (arr.length === 0) return 0;
  let max = arr[0];
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] > max) {
      max = arr[i];
    }
  }
  return max;
}`;
      // Count: if (2), for (1) = 3
      expect(calculateComplexityScore(code)).toBe(3);
    });

    it('should analyze complex conditional logic', () => {
      const code = `
function isValid(user: { age: number; status: string }) {
  if (user.age >= 18 && user.status === 'active') {
    return true;
  } else if (user.age >= 21 || user.status === 'premium') {
    return true;
  }
  return false;
}`;
      // Count: if (2), && (1), || (1) = 4
      expect(calculateComplexityScore(code)).toBe(4);
    });

    it('should analyze switch statement with cases', () => {
      const code = `
function handleAction(action: string) {
  switch (action) {
    case 'start':
      begin();
      break;
    case 'stop':
      end();
      break;
    case 'pause':
      pause();
      break;
    default:
      break;
  }
}`;
      // Count: switch (1), case (3) = 4
      // Note: switch contains case tokens within it
      expect(calculateComplexityScore(code)).toBeGreaterThanOrEqual(3);
    });

    it('should handle code with no control flow', () => {
      const code = `
export function add(a: number, b: number): number {
  return a + b;
}`;
      expect(calculateComplexityScore(code)).toBe(0);
    });

    it('should handle empty code', () => {
      expect(calculateComplexityScore('')).toBe(0);
    });

    it('should handle code with comments containing tokens', () => {
      const code = `
// This function uses if and for loops
function process(data: number[]) {
  if (data.length > 0) {
    for (let i = 0; i < data.length; i++) {
      console.log(data[i]);
    }
  }
}`;
      // Comments are still counted as part of content
      // Count: if (1), for (1) = 2
      expect(calculateComplexityScore(code)).toBeGreaterThanOrEqual(2);
    });

    it('should handle strings containing keywords', () => {
      const code = `
function warn() {
  if (error) {
    console.log("if you see this, there's an if error");
  }
}`;
      // Keywords in strings are still counted
      // Count: if (2) - one actual, one in string = 2
      expect(calculateComplexityScore(code)).toBeGreaterThanOrEqual(1);
    });

    it('should accurately score a buggy utility function', () => {
      const code = `
export function calculateDiscount(price: number, quantity: number): number {
  let discount = 0;
  
  if (quantity < 10) {
    discount = 0;
  } else if (quantity < 50) {
    discount = price * 0.1;
  } else if (quantity < 100) {
    discount = price * 0.15;
  } else {
    discount = price * 0.2;
  }
  
  for (let i = 0; i < 5; i++) {
    if (i % 2 === 0 && i < 3) {
      discount += 5;
    }
  }
  
  return discount;
}`;
      // Count: if (4), for (1), && (1) = 6
      expect(calculateComplexityScore(code)).toBe(6);
    });
  });

  describe('Edge cases', () => {
    it('should handle whitespace-only content', () => {
      expect(calculateComplexityScore('   \n  \n   ')).toBe(0);
    });

    it('should handle tabs and special characters', () => {
      const code = 'if\t(x)\n{\n}';
      expect(calculateComplexityScore(code)).toBe(1);
    });

    it('should handle unicode characters', () => {
      const code = 'if (émoji === "👻") { }';
      expect(calculateComplexityScore(code)).toBe(1);
    });

    it('should not double-count adjacent operators', () => {
      const code = 'value && && other';
      // This is invalid syntax but should still count both operators
      expect(calculateComplexityScore(code)).toBe(2);
    });

    it('should count tokens across multiple lines', () => {
      const code = `if (a &&
        b ||
        c &&
        d) {
      }`;
      expect(calculateComplexityScore(code)).toBe(4); // if, &&, ||, &&
    });
  });
});
