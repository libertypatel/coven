import { describe, it, expect } from 'vitest';
import { matchAnswer } from './riddle-matcher';

const accepted = ['echo', 'an echo'];

describe('matchAnswer', () => {
  it('matches an exact answer', () => {
    expect(matchAnswer('echo', accepted)).toBe(true);
    expect(matchAnswer('an echo', accepted)).toBe(true);
  });

  it('ignores letter case', () => {
    expect(matchAnswer('ECHO', accepted)).toBe(true);
    expect(matchAnswer('An EcHo', accepted)).toBe(true);
  });

  it('ignores surrounding whitespace', () => {
    expect(matchAnswer('  echo\t\n', accepted)).toBe(true);
  });

  it('rejects wrong answers', () => {
    expect(matchAnswer('shadow', accepted)).toBe(false);
    expect(matchAnswer('ech', accepted)).toBe(false);
    expect(matchAnswer('', accepted)).toBe(false);
  });
});
