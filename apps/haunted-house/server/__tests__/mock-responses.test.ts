import { describe, it, expect } from 'vitest';
import { MockProvider } from '@coven/coven';
import { getMockResponses } from '../src/lib/mock-responses';

describe('getMockResponses', () => {
  it('returns an array for utility3.ts', () => {
    const responses = getMockResponses('utility3.ts');
    expect(responses).not.toBeNull();
    expect(Array.isArray(responses)).toBe(true);
  });

  it('returns an array for utility5.ts', () => {
    const responses = getMockResponses('utility5.ts');
    expect(responses).not.toBeNull();
    expect(Array.isArray(responses)).toBe(true);
  });

  it('returns an array for utility6.ts', () => {
    const responses = getMockResponses('utility6.ts');
    expect(responses).not.toBeNull();
    expect(Array.isArray(responses)).toBe(true);
  });

  it('returns null for a non-planted-bug file', () => {
    expect(getMockResponses('utility1.ts')).toBeNull();
    expect(getMockResponses('utility2.ts')).toBeNull();
    expect(getMockResponses('utility4.ts')).toBeNull();
  });

  it('returns null for an unknown filename', () => {
    expect(getMockResponses('unknown.ts')).toBeNull();
    expect(getMockResponses('')).toBeNull();
  });

  it('returns exactly 6 responses for each planted-bug file', () => {
    for (const filename of ['utility3.ts', 'utility5.ts', 'utility6.ts']) {
      const responses = getMockResponses(filename)!;
      expect(responses).toHaveLength(6);
    }
  });

  it('returns a fresh copy on each call (not the same array reference)', () => {
    const a = getMockResponses('utility3.ts')!;
    const b = getMockResponses('utility3.ts')!;
    expect(a).not.toBe(b);
    expect(a).toEqual(b);
  });

  it('each response is a non-empty string', () => {
    for (const filename of ['utility3.ts', 'utility5.ts', 'utility6.ts']) {
      const responses = getMockResponses(filename)!;
      for (const r of responses) {
        expect(typeof r).toBe('string');
        expect(r.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('MockProvider consumes getMockResponses in order', () => {
  it('returns responses sequentially for utility3.ts', async () => {
    const responses = getMockResponses('utility3.ts')!;
    const provider = new MockProvider(responses);

    for (const expected of responses) {
      const actual = await provider.chat('system', [{ role: 'user', content: 'task' }]);
      expect(actual).toBe(expected);
    }
  });

  it('returns responses sequentially for utility5.ts', async () => {
    const responses = getMockResponses('utility5.ts')!;
    const provider = new MockProvider(responses);

    for (const expected of responses) {
      const actual = await provider.chat('system', [{ role: 'user', content: 'task' }]);
      expect(actual).toBe(expected);
    }
  });

  it('returns responses sequentially for utility6.ts', async () => {
    const responses = getMockResponses('utility6.ts')!;
    const provider = new MockProvider(responses);

    for (const expected of responses) {
      const actual = await provider.chat('system', [{ role: 'user', content: 'task' }]);
      expect(actual).toBe(expected);
    }
  });

  it('throws QueueExhaustedError after all responses are consumed', async () => {
    const responses = getMockResponses('utility3.ts')!;
    const provider = new MockProvider(responses);

    // Drain the queue
    for (let i = 0; i < responses.length; i++) {
      await provider.chat('system', [{ role: 'user', content: 'task' }]);
    }

    // Next call should throw
    await expect(
      provider.chat('system', [{ role: 'user', content: 'task' }])
    ).rejects.toThrow();
  });

  it('fixer response (index 1) for utility3.ts contains the corrected operator', () => {
    const responses = getMockResponses('utility3.ts')!;
    // Index 1 is the Fixer's run-turn response (corrected file content)
    expect(responses[1]).toContain('numbers[i] > max');
    // Must not contain the buggy operator
    expect(responses[1]).not.toContain('numbers[i] < max');
  });

  it('fixer response (index 1) for utility5.ts contains "return count" without subtraction', () => {
    const responses = getMockResponses('utility5.ts')!;
    expect(responses[1]).toContain('return count;');
    expect(responses[1]).not.toContain('return count - 1');
  });

  it('fixer response (index 1) for utility6.ts removes the tautological OR condition', () => {
    const responses = getMockResponses('utility6.ts')!;
    expect(responses[1]).not.toContain('||');
    expect(responses[1]).toContain('% 2 !== 0');
  });

  it('vote responses (indices 3–5) each contain "approve"', () => {
    for (const filename of ['utility3.ts', 'utility5.ts', 'utility6.ts']) {
      const responses = getMockResponses(filename)!;
      for (const voteResponse of responses.slice(3)) {
        expect(voteResponse.toLowerCase()).toContain('approve');
      }
    }
  });
});
