import { describe, it } from 'vitest';
import fc from 'fast-check';
import { matchAnswer } from './riddle-matcher.js';

// Feature: the-haunting, Property 1: Riddle matching ignores case and surrounding whitespace
// **Validates: Requirements 2.1**
describe('Property 1: Riddle matching ignores case and surrounding whitespace', () => {
  const ws = fc.stringOf(fc.constantFrom(' ', '\t', '\n', '\r'), { maxLength: 5 });
  const word = fc.stringOf(
    fc.constantFrom(...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 '.split('')),
    { minLength: 1, maxLength: 20 },
  ).filter((s) => s.trim().length > 0);

  it('matches any case/whitespace variant of an accepted answer', () => {
    fc.assert(
      fc.property(
        fc.array(word, { minLength: 1, maxLength: 4 }),
        fc.nat(),
        ws,
        ws,
        fc.constantFrom('upper', 'lower', 'swap'),
        (accepted, idx, pre, post, mode) => {
          const base = accepted[idx % accepted.length];
          const cased =
            mode === 'upper'
              ? base.toUpperCase()
              : mode === 'lower'
                ? base.toLowerCase()
                : [...base].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join('');
          return matchAnswer(pre + cased + post, accepted);
        },
      ),
      { numRuns: 100 },
    );
  });
});
