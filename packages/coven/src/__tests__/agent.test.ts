import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import { Agent } from '../agent';
import { MockProvider } from '../mock-provider';
import type { ChatProvider, Message } from '../types';

// ---------------------------------------------------------------------------
// Unit tests (Requirements 1.1–1.6, 7.1)
// ---------------------------------------------------------------------------

describe('Agent – unit tests', () => {
  it('returns the response from the provider', async () => {
    const provider = new MockProvider(['hello from LLM']);
    const agent = new Agent('Alice', 'You are a helpful assistant.', provider);
    const messages: Message[] = [{ role: 'user', content: 'hi' }];
    const result = await agent.respond(messages);
    expect(result).toBe('hello from LLM');
  });

  it('forwards the agent role as system prompt to the provider', async () => {
    const chatSpy = vi.fn().mockResolvedValue('ok');
    const spyProvider: ChatProvider = { chat: chatSpy };
    const agent = new Agent('Bob', 'Expert coder', spyProvider);
    await agent.respond([{ role: 'user', content: 'write code' }]);
    expect(chatSpy).toHaveBeenCalledWith(
      'Expert coder',
      [{ role: 'user', content: 'write code' }]
    );
  });

  it('propagates provider errors without wrapping', async () => {
    const original = new Error('provider exploded');
    const failProvider: ChatProvider = {
      chat: () => Promise.reject(original),
    };
    const agent = new Agent('Carol', 'some role', failProvider);
    await expect(agent.respond([{ role: 'user', content: 'x' }])).rejects.toBe(original);
  });

  it('throws when messages is empty', async () => {
    const provider = new MockProvider(['irrelevant']);
    const agent = new Agent('Dave', 'some role', provider);
    await expect(agent.respond([])).rejects.toThrow('At least one message is required');
  });

  it('throws when name is empty', () => {
    expect(() => new Agent('', 'role', new MockProvider([]))).toThrow();
  });

  it('throws when name exceeds 256 characters', () => {
    expect(() => new Agent('a'.repeat(257), 'role', new MockProvider([]))).toThrow();
  });

  it('throws when role is empty', () => {
    expect(() => new Agent('valid', '', new MockProvider([]))).toThrow();
  });

  it('throws when role exceeds 2048 characters', () => {
    expect(() => new Agent('valid', 'r'.repeat(2049), new MockProvider([]))).toThrow();
  });

  it('accepts name at boundary lengths (1 and 256)', () => {
    expect(() => new Agent('a', 'role', new MockProvider([]))).not.toThrow();
    expect(() => new Agent('a'.repeat(256), 'role', new MockProvider([]))).not.toThrow();
  });

  it('accepts role at boundary lengths (1 and 2048)', () => {
    expect(() => new Agent('name', 'r', new MockProvider([]))).not.toThrow();
    expect(() => new Agent('name', 'r'.repeat(2048), new MockProvider([]))).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Property-based tests (Requirements 1.3, 1.4, 1.6)
// ---------------------------------------------------------------------------

// Feature: coven-core-framework, Property 1: Agent respond round-trip
describe('Agent – Property 1: respond round-trip', () => {
  it('returns exactly what the provider returned, for any non-empty messages array', async () => {
    // Validates: Requirements 1.3, 1.4
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({ role: fc.string({ minLength: 1 }), content: fc.string() }),
          { minLength: 1 }
        ),
        fc.string(),
        async (messages, providerResponse) => {
          const provider = new MockProvider([providerResponse]);
          const agent = new Agent('TestAgent', 'A role', provider);
          const result = await agent.respond(messages);
          expect(result).toBe(providerResponse);
        }
      )
    );
  });
});

// Feature: coven-core-framework, Property 2: Empty messages rejection
describe('Agent – Property 2: empty messages rejection', () => {
  it('always throws and never calls the provider when messages is empty', async () => {
    // Validates: Requirements 1.6
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1, maxLength: 256 }),
        fc.string({ minLength: 1, maxLength: 2048 }),
        async (name, role) => {
          const chatSpy = vi.fn().mockResolvedValue('should not be called');
          const spyProvider: ChatProvider = { chat: chatSpy };
          const agent = new Agent(name, role, spyProvider);
          await expect(agent.respond([])).rejects.toThrow();
          expect(chatSpy).not.toHaveBeenCalled();
        }
      )
    );
  });
});
