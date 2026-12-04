import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Coven } from '@coven/coven';
import type { CovenEvent } from '@coven/coven';
import { initializeLLMProvider, resetLLMProvider } from '../src/lib/llm-provider.js';
import { Agent, MockProvider } from '@coven/coven';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { createCovenInstance, runExorcism, ExorcismError, voteAndApply } from '../src/lib/exorcism.js';

const originalEnv = { ...process.env };

describe('createCovenInstance', () => {
  beforeEach(() => {
    resetLLMProvider();
    process.env = { ...originalEnv };
    delete process.env.LLM_API_KEY;
    initializeLLMProvider();
  });
  afterEach(() => {
    process.env = { ...originalEnv };
    resetLLMProvider();
  });

  it('returns a Coven with Diagnoser, Fixer, Verifier and the source as task', async () => {
    const source = 'export function foo() {}';
    const coven = createCovenInstance('utility3.ts', source);
    expect(coven).toBeInstanceOf(Coven);

    const memory = await coven.run(1);
    const roles = memory.map((m) => m.role);
    expect(roles).toEqual(expect.arrayContaining(['Diagnoser', 'Fixer', 'Verifier']));
    expect(memory[0].content).toBe(source);
  });

  it('forwards all emitted events to onEvent', async () => {
    const seen: CovenEvent[] = [];
    const coven = createCovenInstance('utility3.ts', 'x', (e) => seen.push(e));
    await coven.run(1);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.map((e) => e.type)).toContain('agent-thinking');
    expect(seen).toEqual(coven.getLog());
  });
});

describe('runExorcism', () => {
  beforeEach(() => {
    resetLLMProvider();
    process.env = { ...originalEnv };
    delete process.env.LLM_API_KEY;
    initializeLLMProvider();
  });
  afterEach(() => {
    process.env = { ...originalEnv };
    resetLLMProvider();
  });

  it('runs with MockProvider, captures events and extracts the Fixer output', async () => {
    const coven = createCovenInstance('utility3.ts', 'buggy source');
    const result = await runExorcism(coven);
    expect(result.proposedFix).toContain('findMaxValue');
    expect(result.proposedFix).toContain('numbers[i] > max');
    expect(result.memory[0].content).toBe('buggy source');
    expect(result.events).toEqual(coven.getLog());
    expect(result.events.filter((e) => e.type === 'agent-message')).toHaveLength(3);
  });

  it('uses the last Fixer message and strips a wrapping code fence', async () => {
    const provider = new MockProvider(['diag', '```ts\nfixed();\n```', 'ok']);
    const coven = new Coven(
      [
        new Agent('Diagnoser', 'r', provider),
        new Agent('Fixer', 'r', provider),
        new Agent('Verifier', 'r', provider),
      ],
      'task',
    );
    const result = await runExorcism(coven, 1);
    expect(result.proposedFix).toBe('fixed();\n');
  });

  it('throws ExorcismError with captured events when an agent fails', async () => {
    const coven = createCovenInstance('unknown-file.ts', 'x'); // empty mock queue
    const err = await runExorcism(coven).catch((e) => e);
    expect(err).toBeInstanceOf(ExorcismError);
    expect((err as ExorcismError).events.map((e) => e.type)).toContain('error');
  });

  it('throws ExorcismError when the Fixer returns nothing', async () => {
    const provider = new MockProvider(['diag', '   ', 'ok']);
    const coven = new Coven(
      [
        new Agent('Diagnoser', 'r', provider),
        new Agent('Fixer', 'r', provider),
        new Agent('Verifier', 'r', provider),
      ],
      'task',
    );
    await expect(runExorcism(coven, 1)).rejects.toThrow(/no proposed fix/);
  });
});

describe('voteAndApply', () => {
  let dir: string;
  const ORIGINAL = 'export const x = 1;\n';
  const passJson = JSON.stringify({ testResults: [{ status: 'passed', assertionResults: [{ status: 'passed' }] }] });
  const failJson = JSON.stringify({ testResults: [{ status: 'failed', assertionResults: [{ status: 'failed' }] }] });

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'exorcism-'));
    await fs.mkdir(path.join(dir, 'src', '__tests__'), { recursive: true });
    await fs.writeFile(path.join(dir, 'src', 'utility3.ts'), ORIGINAL);
    await fs.writeFile(path.join(dir, 'src', '__tests__', 'utility3.test.ts'), "import '../utility3';\n");
  });
  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  async function setup(votes: string[]) {
    const provider = new MockProvider(['diag', 'export const x = 2;\n', 'ok', ...votes]);
    const coven = new Coven(
      [
        new Agent('Diagnoser', 'r', provider),
        new Agent('Fixer', 'r', provider),
        new Agent('Verifier', 'r', provider),
      ],
      'task',
    );
    const run = await runExorcism(coven, 1);
    return { coven, run };
  }
  const read = () => fs.readFile(path.join(dir, 'src', 'utility3.ts'), 'utf-8');

  it('overwrites the file when approved and tests pass', async () => {
    const { coven, run } = await setup(['approve', 'approve', 'approve']);
    const out = await voteAndApply(coven, 'utility3.ts', run, {
      sampleProjectDir: dir,
      execFn: async () => passJson,
    });
    expect(out).toMatchObject({ decision: 'approved', applied: true, testsPassed: true });
    expect(out.events.map((e) => e.type)).toContain('vote-result');
    expect(await read()).toBe('export const x = 2;\n');
    expect(await fs.readdir(path.join(dir, 'src'))).toEqual(expect.not.arrayContaining(['.utility3.ts.apply']));
  });

  it('leaves the file untouched when rejected', async () => {
    const { coven, run } = await setup(['reject', 'reject', 'reject']);
    const out = await voteAndApply(coven, 'utility3.ts', run, {
      sampleProjectDir: dir,
      execFn: async () => passJson,
    });
    expect(out).toMatchObject({ decision: 'rejected', applied: false });
    expect(await read()).toBe(ORIGINAL);
  });

  it('does not apply when approved but tests failed', async () => {
    const { coven, run } = await setup(['approve', 'approve', 'approve']);
    const out = await voteAndApply(coven, 'utility3.ts', run, {
      sampleProjectDir: dir,
      execFn: async () => failJson,
    });
    expect(out).toMatchObject({ decision: 'approved', applied: false, testsPassed: false });
    expect(await read()).toBe(ORIGINAL);
  });

  it('throws ExorcismError when the test runner fails, leaving the file untouched', async () => {
    const { coven, run } = await setup([]);
    await expect(
      voteAndApply(coven, 'utility3.ts', run, {
        sampleProjectDir: dir,
        execFn: async () => {
          throw new Error('Test runner failure');
        },
      }),
    ).rejects.toBeInstanceOf(ExorcismError);
    expect(await read()).toBe(ORIGINAL);
  });

  it('throws ExorcismError when voting fails', async () => {
    const { coven, run } = await setup([]);
    coven.vote = async () => {
      throw new Error('provider down');
    };
    await expect(
      voteAndApply(coven, 'utility3.ts', run, { sampleProjectDir: dir, execFn: async () => passJson }),
    ).rejects.toThrow(/Vote failed/);
    expect(await read()).toBe(ORIGINAL);
  });
});
