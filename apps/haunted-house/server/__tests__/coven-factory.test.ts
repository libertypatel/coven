import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Coven, MockProvider } from '@coven/coven';
import { initializeLLMProvider, resetLLMProvider } from '../src/lib/llm-provider.js';
import { createCoven } from '../src/lib/coven-factory.js';

const originalEnv = { ...process.env };

describe('createCoven', () => {
  beforeEach(() => {
    resetLLMProvider();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    resetLLMProvider();
  });

  describe('return value', () => {
    it('returns a Coven instance', () => {
      delete process.env.LLM_API_KEY;
      initializeLLMProvider();

      const coven = createCoven('utility3.ts', 'export function foo() {}');

      expect(coven).toBeInstanceOf(Coven);
    });

    it('returns a Coven instance for each of the three planted-bug files', () => {
      delete process.env.LLM_API_KEY;
      initializeLLMProvider();

      for (const filename of ['utility3.ts', 'utility5.ts', 'utility6.ts']) {
        const coven = createCoven(filename, 'export function foo() {}');
        expect(coven).toBeInstanceOf(Coven);
      }
    });

    it('returns a Coven instance for a non-buggy file', () => {
      delete process.env.LLM_API_KEY;
      initializeLLMProvider();

      const coven = createCoven('utility1.ts', 'export function foo() {}');

      expect(coven).toBeInstanceOf(Coven);
    });
  });

  describe('MockProvider usage when no API key is set', () => {
    it('uses MockProvider when LLM_API_KEY is not set', async () => {
      delete process.env.LLM_API_KEY;
      initializeLLMProvider();

      const coven = createCoven('utility3.ts', 'export function foo() {}');

      // The Coven should run with MockProvider responses — it should not throw
      // on the first turn because scripted responses are pre-loaded.
      const memory = await coven.run(1);

      // With 3 agents (Diagnoser, Fixer, Verifier) and 1 turn, shared memory
      // has the initial task message plus 3 agent responses.
      expect(memory.length).toBe(4);
    });

    it('pre-loads scripted responses so MockProvider does not exhaust the queue', async () => {
      delete process.env.LLM_API_KEY;
      initializeLLMProvider();

      const coven = createCoven('utility3.ts', 'some source code');

      // Running 1 turn (3 agent calls) should succeed without throwing QueueExhaustedError.
      await expect(coven.run(1)).resolves.toBeDefined();
    });

    it('each planted-bug file gets its own scripted response queue', async () => {
      delete process.env.LLM_API_KEY;
      initializeLLMProvider();

      // All three planted-bug files should run without queue exhaustion.
      for (const filename of ['utility3.ts', 'utility5.ts', 'utility6.ts']) {
        const coven = createCoven(filename, 'export function foo() {}');
        await expect(coven.run(1)).resolves.toBeDefined();
      }
    });

    it('Fixer agent response contains the corrected source code for utility3.ts', async () => {
      delete process.env.LLM_API_KEY;
      initializeLLMProvider();

      const coven = createCoven('utility3.ts', 'some buggy source');

      const memory = await coven.run(1);

      // Memory layout: [task, Diagnoser, Fixer, Verifier]
      const fixerMessage = memory.find((m) => m.role === 'Fixer');
      expect(fixerMessage).toBeDefined();
      // The fixer response should contain the corrected comparison operator.
      expect(fixerMessage!.content).toContain('numbers[i] > max');
    });

    it('vote returns approved when MockProvider verifier response contains approve', async () => {
      delete process.env.LLM_API_KEY;
      initializeLLMProvider();

      const coven = createCoven('utility3.ts', 'some buggy source');

      // Run agents (consumes Diagnoser + Fixer responses from the queue).
      await coven.run(1);

      // The vote call consumes the Verifier response ("approve").
      const result = await coven.vote('Tests passed for the fixed file');

      expect(result.decision).toBe('approved');
    });
  });

  describe('independent provider instances per createCoven call', () => {
    it('two createCoven calls for the same file use independent MockProvider instances', async () => {
      delete process.env.LLM_API_KEY;
      initializeLLMProvider();

      const coven1 = createCoven('utility3.ts', 'code1');
      const coven2 = createCoven('utility3.ts', 'code2');

      // Both should be runnable independently without one draining the other's queue.
      await expect(coven1.run(1)).resolves.toBeDefined();
      await expect(coven2.run(1)).resolves.toBeDefined();
    });
  });
});
