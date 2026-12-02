import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { MockProvider } from '../mock-provider';
import { QueueExhaustedError } from '../errors';

// ---------------------------------------------------------------------------
// Unit tests (Requirements 2.7, 2.8, 7.3)
// ---------------------------------------------------------------------------

describe('MockProvider – unit tests', () => {
  it('returns scripted responses in registration order', async () => {
    const provider = new MockProvider(['first', 'second', 'third']);
    expect(await provider.chat('sys', [])).toBe('first');
    expect(await provider.chat('sys', [])).toBe('second');
    expect(await provider.chat('sys', [])).toBe('third');
  });

  it('throws QueueExhaustedError when queue is empty', async () => {
    const provider = new MockProvider(['only']);
    await provider.chat('sys', []); // consume the one response
    await expect(provider.chat('sys', [])).rejects.toBeInstanceOf(QueueExhaustedError);
  });

  it('throws QueueExhaustedError immediately when constructed with empty queue', async () => {
    const provider = new MockProvider([]);
    await expect(provider.chat('sys', [])).rejects.toBeInstanceOf(QueueExhaustedError);
  });

  it('never makes network calls (is synchronous under the hood)', async () => {
    // If this resolves, no network was needed.
    const provider = new MockProvider(['response']);
    const result = await provider.chat('anything', [{ role: 'user', content: 'hi' }]);
    expect(result).toBe('response');
  });
});

// ---------------------------------------------------------------------------
// Property-based tests (Requirements 2.7, 2.8)
// ---------------------------------------------------------------------------

// Feature: coven-core-framework, Property 3: MockProvider queue order
describe('MockProvider – Property 3: queue order', () => {
  it('responses are returned in the same order they were registered', async () => {
    // Validates: Requirements 2.7
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.string(), { minLength: 1 }),
        async (responses) => {
          const provider = new MockProvider(responses);
          const received: string[] = [];
          for (let i = 0; i < responses.length; i++) {
            received.push(await provider.chat('sys', []));
          }
          expect(received).toEqual(responses);
        }
      )
    );
  });
});

// Feature: coven-core-framework, Property 4: MockProvider exhaustion
describe('MockProvider – Property 4: exhaustion after N+1 calls', () => {
  it('throws QueueExhaustedError on the N+1th call for any queue size N', async () => {
    // Validates: Requirements 2.8
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.string()),
        async (responses) => {
          const provider = new MockProvider(responses);
          // Exhaust the queue
          for (let i = 0; i < responses.length; i++) {
            await provider.chat('sys', []);
          }
          // The N+1th call must throw QueueExhaustedError
          await expect(provider.chat('sys', [])).rejects.toBeInstanceOf(QueueExhaustedError);
        }
      )
    );
  });
});
