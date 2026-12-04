/**
 * Temp_Copy creation and testing (task 5.4).
 *
 * Writes a proposed fix to a dotfile next to the original source
 * (`src/.utility3.temp.ts`) so the route validator and the scanner ignore it,
 * runs the matching Vitest file against it, and always removes the temp files.
 */

import fs from 'fs/promises';
import path from 'path';
import { randomBytes } from 'crypto';
import { resolveSampleProjectDir } from './paths.js';
import { defaultExec, type ExecFn, type VitestJsonOutput } from './vitest-runner.js';

export interface TestProposedFixOptions {
  /** Absolute path of the sample project. Defaults to the cwd-based convention used by the routes. */
  sampleProjectDir?: string;
  /** Injectable command runner (defaults to the real one). */
  execFn?: ExecFn;
}

/** `utility3.ts` -> `.utility3.temp.ts`, or `.utility3.<token>.temp.ts` with a per-call token */
export function getTempCopyName(filename: string, token?: string): string {
  return `.${path.basename(filename, '.ts')}${token ? `.${token}` : ''}.temp.ts`;
}

/** `utility3.ts` -> `.utility3.temp.test.ts`, or `.utility3.<token>.temp.test.ts` */
export function getTempTestName(filename: string, token?: string): string {
  return `.${path.basename(filename, '.ts')}${token ? `.${token}` : ''}.temp.test.ts`;
}

function defaultSampleProjectDir(): string {
  return resolveSampleProjectDir();
}

/** Decide pass/fail from Vitest JSON. Throws if the output is unusable. */
function evaluateOutput(stdout: string): boolean {
  let parsed: VitestJsonOutput & { testResults?: Array<{ status?: string }> };
  try {
    parsed = JSON.parse(stdout);
  } catch {
    throw new Error('Failed to parse test output');
  }
  if (!parsed || !Array.isArray(parsed.testResults)) {
    throw new Error('Failed to parse test output');
  }
  // No test file ran (e.g. file was not collected): treat as not passing.
  if (parsed.testResults.length === 0) return false;
  return parsed.testResults.every(
    (r) =>
      r.status !== 'failed' &&
      (r.assertionResults ?? []).every((a) => a.status !== 'failed')
  );
}

/**
 * Test a proposed fix without touching the original file.
 *
 * @returns true when all related tests pass against the Temp_Copy, false otherwise
 * @throws "Test runner failure" / "Failed to parse test output" when Vitest cannot be run or parsed
 */
export async function testProposedFix(
  filename: string,
  proposedContent: string,
  options: TestProposedFixOptions = {}
): Promise<boolean> {
  const sampleDir = options.sampleProjectDir ?? defaultSampleProjectDir();
  const execFn = options.execFn ?? defaultExec;
  const srcDir = path.join(sampleDir, 'src');
  const base = path.basename(filename, '.ts');

  // Per-call token: concurrent runs (tests, two servers) never share or delete each other's temp files.
  const token = randomBytes(4).toString('hex');
  const tempModule = `.${base}.${token}.temp`;
  const tempPath = path.join(srcDir, getTempCopyName(filename, token));
  const testRel = path.join('src', '__tests__', getTempTestName(filename, token));
  const tempTestPath = path.join(sampleDir, testRel);
  const originalTestPath = path.join(srcDir, '__tests__', `${base}.test.ts`);

  try {
    await fs.writeFile(tempPath, proposedContent, 'utf-8');

    // Clone the related test file, pointing its import at the Temp_Copy.
    const testSource = await fs.readFile(originalTestPath, 'utf-8');
    const rewritten = testSource.replace(
      new RegExp(`(['"])\\.\\./${base}(\\.ts)?\\1`, 'g'),
      `$1../${tempModule}$1`
    );
    await fs.writeFile(tempTestPath, rewritten, 'utf-8');

    const stdout = await execFn(
      // HH_TEMP_RUN=1 lets the sample project's config include dotfile temp tests.
      `HH_TEMP_RUN=1 npx vitest run ${testRel} --reporter=json`,
      sampleDir
    );
    if (stdout.trim().length === 0) {
      throw new Error('Failed to parse test output');
    }
    return evaluateOutput(stdout);
  } finally {
    await fs.rm(tempPath, { force: true });
    await fs.rm(tempTestPath, { force: true });
  }
}
