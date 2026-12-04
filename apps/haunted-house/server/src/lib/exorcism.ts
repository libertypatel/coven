import fs from 'fs/promises';
import path from 'path';
import { resolveSampleProjectDir } from './paths.js';
import type { Coven, CovenEvent, Message, VoteResult } from '@coven/coven';
import { createCoven } from './coven-factory.js';
import { testProposedFix, type TestProposedFixOptions } from './temp-copy.js';

/** Callback invoked for every event the Coven emits (used for SSE in 6.3). */
export type CovenEventListener = (event: CovenEvent) => void;

/**
 * Creates a Coven (Diagnoser, Fixer, Verifier) for the given source file,
 * with the source code as the initial task. The provider (MockProvider with
 * scripted responses, or LLMProvider) is chosen by `createCoven`.
 *
 * If `onEvent` is given, it is registered for all event types so callers can
 * stream or capture events as they happen.
 *
 * @param filename   - basename of the source file, e.g. "utility3.ts"
 * @param sourceCode - full text of the source file
 * @param onEvent    - optional listener for all Coven events
 */
export function createCovenInstance(
  filename: string,
  sourceCode: string,
  onEvent?: CovenEventListener,
): Coven {
  const coven = createCoven(filename, sourceCode);
  if (onEvent) {
    coven.on('*', onEvent);
  }
  return coven;
}

/**
 * Number of rounds for `Coven.run()`. One round invokes Diagnoser, Fixer and
 * Verifier once each, which matches the design's three-step flow and the
 * scripted MockProvider queue (3 run calls + 3 vote calls).
 */
export const DEFAULT_TURNS = 1;

/** Outcome of `runExorcism`. */
export interface ExorcismRun {
  /** Final shared memory returned by `coven.run()`. */
  memory: Message[];
  /** Events emitted during the run, in order. */
  events: CovenEvent[];
  /** Fixer's final message, used as the proposed file content. */
  proposedFix: string;
}

/** Thrown when the run fails or yields no usable Fixer output. */
export class ExorcismError extends Error {
  constructor(
    message: string,
    /** Events captured before the failure (includes the error event, if any). */
    public readonly events: CovenEvent[],
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'ExorcismError';
  }
}

/** Removes a single wrapping markdown code fence, if present. */
function stripCodeFence(text: string): string {
  const m = /^\s*```[\w-]*\r?\n([\s\S]*?)\r?\n```\s*$/.exec(text);
  return m ? m[1] + '\n' : text;
}

/**
 * Runs the Coven for `turns` rounds, captures emitted events, and extracts
 * the Fixer's last message as the proposed fix.
 *
 * @throws ExorcismError if an agent fails or the Fixer produced no content.
 */
export async function runExorcism(
  coven: Coven,
  turns: number = DEFAULT_TURNS,
): Promise<ExorcismRun> {
  const events: CovenEvent[] = [];
  coven.on('*', (e) => events.push(e));

  let memory: Message[];
  try {
    memory = await coven.run(turns);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ExorcismError(`Exorcism run failed: ${msg}`, events, err);
  }

  const fixerMessages = memory.filter((m) => m.role === 'Fixer');
  const last = fixerMessages[fixerMessages.length - 1];
  const proposedFix = last ? stripCodeFence(last.content) : '';
  if (proposedFix.trim().length === 0) {
    throw new ExorcismError('Fixer produced no proposed fix', events);
  }
  return { memory, events, proposedFix };
}

/** Options for `voteAndApply`. */
export interface VoteAndApplyOptions extends TestProposedFixOptions {}

/** Outcome of `voteAndApply`. */
export interface ExorcismOutcome {
  decision: 'approved' | 'rejected';
  /** True only if the original source file was overwritten. */
  applied: boolean;
  /** Whether the proposed fix passed the tests on the Temp_Copy. */
  testsPassed: boolean;
  /** Full vote result from Coven. */
  vote: VoteResult;
  /** All events captured so far (run + vote). */
  events: CovenEvent[];
}

/** Writes via a dotfile in the same directory, then renames over the target. */
async function atomicOverwrite(target: string, content: string): Promise<void> {
  const tmp = path.join(path.dirname(target), `.${path.basename(target)}.${process.pid}.apply`);
  try {
    await fs.writeFile(tmp, content, 'utf-8');
    await fs.rename(tmp, target);
  } catch (err) {
    await fs.rm(tmp, { force: true });
    throw err;
  }
}

/**
 * Tests the proposed fix on a Temp_Copy, calls `coven.vote()` with the test
 * result as the proposal, and overwrites the real source file only when the
 * vote is approved AND the tests passed.
 *
 * @throws ExorcismError if testing, voting or writing fails (original untouched
 *         unless the final rename itself succeeded).
 */
export async function voteAndApply(
  coven: Coven,
  filename: string,
  run: ExorcismRun,
  options: VoteAndApplyOptions = {},
): Promise<ExorcismOutcome> {
  const sampleDir =
    options.sampleProjectDir ?? resolveSampleProjectDir();
  const events = run.events;
  const fail = (what: string, err: unknown): ExorcismError => {
    const msg = err instanceof Error ? err.message : String(err);
    return new ExorcismError(`${what}: ${msg}`, events, err);
  };

  let testsPassed: boolean;
  try {
    testsPassed = await testProposedFix(filename, run.proposedFix, options);
  } catch (err) {
    throw fail('Testing proposed fix failed', err);
  }

  const proposal = testsPassed
    ? `Tests PASSED for the proposed fix to ${filename}.\n\n${run.proposedFix}`
    : `Tests FAILED for the proposed fix to ${filename}.\n\n${run.proposedFix}`;

  let vote: VoteResult;
  try {
    vote = await coven.vote(proposal);
  } catch (err) {
    throw fail('Vote failed', err);
  }

  let applied = false;
  if (vote.decision === 'approved' && testsPassed) {
    try {
      await atomicOverwrite(path.join(sampleDir, 'src', path.basename(filename)), run.proposedFix);
      applied = true;
    } catch (err) {
      throw fail('Writing fixed file failed', err);
    }
  }
  return { decision: vote.decision, applied, testsPassed, vote, events };
}

/** Options for `performExorcism`. */
export interface PerformExorcismOptions extends VoteAndApplyOptions {
  /** Optional listener for every Coven event (hook for SSE streaming, task 6.3). */
  onEvent?: CovenEventListener;
  /** Number of Coven rounds (defaults to DEFAULT_TURNS). */
  turns?: number;
}

/** Result of a complete exorcism. */
export interface ExorcismResult {
  /** "approved" only if the vote approved, tests passed and the file was overwritten. */
  status: 'approved' | 'rejected';
  hasGhost: boolean;
  /** Full event log of the run and the vote. */
  events: CovenEvent[];
}

/**
 * Full workflow: read source, create Coven, run, test, vote, apply.
 *
 * @throws ExorcismError (or fs errors) on failure; callers must not expose details.
 */
export async function performExorcism(
  filename: string,
  options: PerformExorcismOptions = {},
): Promise<ExorcismResult> {
  const sampleDir =
    options.sampleProjectDir ?? resolveSampleProjectDir();
  const source = await fs.readFile(path.join(sampleDir, 'src', path.basename(filename)), 'utf-8');
  const coven = createCovenInstance(filename, source, options.onEvent);
  const run = await runExorcism(coven, options.turns);
  const outcome = await voteAndApply(coven, filename, run, { ...options, sampleProjectDir: sampleDir });
  return {
    status: outcome.applied ? 'approved' : 'rejected',
    hasGhost: !outcome.applied,
    events: outcome.events,
  };
}
