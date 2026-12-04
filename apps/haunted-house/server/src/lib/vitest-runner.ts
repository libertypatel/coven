/**
 * Vitest runner utilities for executing the sample-project test suite
 * and extracting which test files have failing assertions.
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';

const execAsync = promisify(exec);

/**
 * The Vitest JSON output format produced by `--reporter=json`.
 * We only model the fields we need.
 */
export interface VitestAssertionResult {
  status: 'passed' | 'failed' | 'pending' | 'skipped' | string;
  title: string;
}

export interface VitestTestResult {
  name: string;
  status?: string;
  assertionResults: VitestAssertionResult[];
}

export interface VitestJsonOutput {
  testResults: VitestTestResult[];
}

/**
 * Type for the injectable exec function used by runTestsAndGetFailures.
 * Accepts a command and cwd, returns stdout as a string, or throws.
 */
export type ExecFn = (command: string, cwd: string) => Promise<string>;

/**
 * Parse a Vitest JSON output object and return the basenames of all test
 * files that contain at least one failing assertion.
 *
 * @param output - Parsed Vitest JSON output
 * @returns Sorted array of test file basenames (e.g. ["utility3.test.ts"])
 */
export function extractFailingTestFilenames(output: VitestJsonOutput): string[] {
  const failing = new Set<string>();

  if (!output.testResults || !Array.isArray(output.testResults)) {
    return [];
  }

  for (const result of output.testResults) {
    if (!Array.isArray(result.assertionResults)) continue;

    const hasFailing = result.assertionResults.some(
      (assertion) => assertion.status === 'failed'
    );

    if (hasFailing && result.name) {
      failing.add(path.basename(result.name));
    }
  }

  return Array.from(failing).sort();
}

/**
 * Parse a raw JSON string from Vitest's stdout into a structured output
 * object, then extract failing test file basenames.
 *
 * Throws if the string is not valid JSON or the top-level shape is wrong.
 *
 * @param rawJson - Raw stdout string from Vitest with `--reporter=json`
 * @returns Sorted array of failing test file basenames
 */
export function parseVitestOutput(rawJson: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Failed to parse test output');
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !('testResults' in parsed)
  ) {
    throw new Error('Failed to parse test output');
  }

  return extractFailingTestFilenames(parsed as VitestJsonOutput);
}

/**
 * Default exec implementation used by runTestsAndGetFailures in production.
 *
 * Runs a shell command in the given directory and returns stdout.
 * Vitest exits non-zero when tests fail, causing exec to throw — in that
 * case we extract stdout from the error object (Vitest still writes JSON
 * there) rather than treating it as a runner crash.
 *
 * @throws {Error} with message "Test runner failure" when exec produces no stdout
 */
export async function defaultExec(command: string, cwd: string): Promise<string> {
  try {
    const result = await execAsync(command, {
      cwd,
      maxBuffer: 10 * 1024 * 1024, // 10 MB
    });
    // promisify(exec) resolves with { stdout, stderr } when the real exec is
    // used (via util.promisify.custom). Handle both the real object and any
    // plain-string fallback for compatibility.
    if (typeof result === 'string') {
      return result;
    }
    return (result as { stdout: string }).stdout;
  } catch (err: unknown) {
    // exec throws when the process exits non-zero (normal when tests fail).
    // The error object carries the stdout we still need to parse.
    if (
      err &&
      typeof err === 'object' &&
      'stdout' in err &&
      typeof (err as { stdout: unknown }).stdout === 'string'
    ) {
      const errorStdout = (err as { stdout: string }).stdout;
      if (errorStdout.trim().length === 0) {
        throw new Error('Test runner failure');
      }
      return errorStdout;
    }
    throw new Error('Test runner failure');
  }
}

/**
 * Run the sample-project Vitest suite with `--reporter=json` and return
 * the basenames of all test files that contain at least one failing
 * assertion.
 *
 * Vitest exits non-zero when tests fail, which causes `exec` to throw.
 * In that case the JSON output is still present in `error.stdout`; we
 * attempt to parse it before giving up.
 *
 * Throws with an informative message when:
 * - The process fails to spawn (OS-level error with no stdout)
 * - The stdout cannot be parsed as valid Vitest JSON
 *
 * @param sampleProjectDir - Absolute path to the sample-project root
 * @param execFn - Injectable exec implementation; defaults to `defaultExec`
 * @returns Promise resolving to a sorted array of failing test file basenames
 */
export async function runTestsAndGetFailures(
  sampleProjectDir: string,
  execFn: ExecFn = defaultExec
): Promise<string[]> {
  const stdout = await execFn('npm test --silent -- --reporter=json', sampleProjectDir);

  if (stdout.trim().length === 0) {
    throw new Error('Failed to parse test output');
  }

  return parseVitestOutput(stdout);
}
