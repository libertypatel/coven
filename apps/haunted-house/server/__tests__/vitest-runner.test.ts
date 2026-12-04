/**
 * Tests for vitest-runner.ts
 *
 * Coverage strategy:
 * - extractFailingTestFilenames: pure function, tested directly
 * - parseVitestOutput: pure function, tested directly
 * - runTestsAndGetFailures: tested via injectable execFn to avoid child_process wiring
 * - defaultExec: tested by mocking child_process.exec at the module level
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import path from 'path';

// ---------------------------------------------------------------------------
// Mock child_process BEFORE importing any module that uses it.
// vi.mock is hoisted to the top of the file by Vitest's transform.
// ---------------------------------------------------------------------------
vi.mock('child_process', () => ({ exec: vi.fn() }));

import { exec } from 'child_process';
import {
  extractFailingTestFilenames,
  parseVitestOutput,
  runTestsAndGetFailures,
  defaultExec,
  type VitestJsonOutput,
  type ExecFn,
} from '../src/lib/vitest-runner';

// Typed handle on the mocked exec
const mockExec = exec as unknown as ReturnType<typeof vi.fn>;

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeOutput(
  files: Array<{ name: string; assertions: Array<{ status: string; title: string }> }>
): VitestJsonOutput {
  return {
    testResults: files.map((f) => ({
      name: f.name,
      assertionResults: f.assertions,
    })),
  };
}

function absPath(filename: string): string {
  return `/home/user/project/src/__tests__/${filename}`;
}

/** Realistic JSON for the haunted-house initial state: 3 failing, 3 passing */
const threeFailingJson = JSON.stringify(
  makeOutput([
    {
      name: absPath('utility1.test.ts'),
      assertions: [{ status: 'passed', title: 'adds correctly' }],
    },
    {
      name: absPath('utility2.test.ts'),
      assertions: [{ status: 'passed', title: 'subtracts correctly' }],
    },
    {
      name: absPath('utility3.test.ts'),
      assertions: [
        { status: 'passed', title: 'passes case 1' },
        { status: 'failed', title: 'wrong result for edge case' },
      ],
    },
    {
      name: absPath('utility4.test.ts'),
      assertions: [{ status: 'passed', title: 'multiplies correctly' }],
    },
    {
      name: absPath('utility5.test.ts'),
      assertions: [{ status: 'failed', title: 'off by one error' }],
    },
    {
      name: absPath('utility6.test.ts'),
      assertions: [{ status: 'failed', title: 'wrong operator used' }],
    },
  ])
);

// ---------------------------------------------------------------------------
// extractFailingTestFilenames
// ---------------------------------------------------------------------------

describe('extractFailingTestFilenames', () => {
  it('returns empty array when testResults is empty', () => {
    expect(extractFailingTestFilenames({ testResults: [] })).toEqual([]);
  });

  it('returns empty array when all assertions pass', () => {
    const output = makeOutput([
      {
        name: absPath('utility1.test.ts'),
        assertions: [
          { status: 'passed', title: 'adds correctly' },
          { status: 'passed', title: 'handles zero' },
        ],
      },
    ]);
    expect(extractFailingTestFilenames(output)).toEqual([]);
  });

  it('returns basename when a file has one failing assertion', () => {
    const output = makeOutput([
      {
        name: absPath('utility3.test.ts'),
        assertions: [
          { status: 'passed', title: 'passes case 1' },
          { status: 'failed', title: 'fails case 2' },
        ],
      },
    ]);
    expect(extractFailingTestFilenames(output)).toEqual(['utility3.test.ts']);
  });

  it('returns multiple failing basenames sorted alphabetically', () => {
    const output = makeOutput([
      { name: absPath('utility6.test.ts'), assertions: [{ status: 'failed', title: 'x' }] },
      { name: absPath('utility3.test.ts'), assertions: [{ status: 'failed', title: 'y' }] },
      { name: absPath('utility5.test.ts'), assertions: [{ status: 'failed', title: 'z' }] },
    ]);
    expect(extractFailingTestFilenames(output)).toEqual([
      'utility3.test.ts',
      'utility5.test.ts',
      'utility6.test.ts',
    ]);
  });

  it('excludes files where all assertions pass', () => {
    const output = makeOutput([
      { name: absPath('utility1.test.ts'), assertions: [{ status: 'passed', title: 'ok' }] },
      { name: absPath('utility3.test.ts'), assertions: [{ status: 'failed', title: 'nope' }] },
      { name: absPath('utility2.test.ts'), assertions: [{ status: 'passed', title: 'ok' }] },
    ]);
    expect(extractFailingTestFilenames(output)).toEqual(['utility3.test.ts']);
  });

  it('deduplicates when the same file appears multiple times', () => {
    const output = makeOutput([
      { name: absPath('utility3.test.ts'), assertions: [{ status: 'failed', title: 'a' }] },
      { name: absPath('utility3.test.ts'), assertions: [{ status: 'failed', title: 'b' }] },
    ]);
    expect(extractFailingTestFilenames(output)).toEqual(['utility3.test.ts']);
  });

  it('strips directory path and returns basename only', () => {
    const output = makeOutput([
      {
        name: '/very/deep/nested/path/utility5.test.ts',
        assertions: [{ status: 'failed', title: 'x' }],
      },
    ]);
    const result = extractFailingTestFilenames(output);
    expect(result).toEqual(['utility5.test.ts']);
    expect(result[0]).not.toContain('/');
  });

  it('handles missing assertionResults gracefully', () => {
    const output = {
      testResults: [
        { name: absPath('utility1.test.ts'), assertionResults: undefined as any },
      ],
    } as VitestJsonOutput;
    expect(extractFailingTestFilenames(output)).toEqual([]);
  });

  it('handles missing testResults property gracefully', () => {
    const output = {} as VitestJsonOutput;
    expect(extractFailingTestFilenames(output)).toEqual([]);
  });

  it('ignores pending and skipped statuses', () => {
    const output = makeOutput([
      {
        name: absPath('utility4.test.ts'),
        assertions: [
          { status: 'pending', title: 'pending test' },
          { status: 'skipped', title: 'skipped test' },
          { status: 'passed', title: 'passing test' },
        ],
      },
    ]);
    expect(extractFailingTestFilenames(output)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// parseVitestOutput
// ---------------------------------------------------------------------------

describe('parseVitestOutput', () => {
  it('parses valid JSON and returns failing basenames', () => {
    const output = makeOutput([
      { name: absPath('utility3.test.ts'), assertions: [{ status: 'failed', title: 'x' }] },
      { name: absPath('utility1.test.ts'), assertions: [{ status: 'passed', title: 'y' }] },
    ]);
    expect(parseVitestOutput(JSON.stringify(output))).toEqual(['utility3.test.ts']);
  });

  it('throws "Failed to parse test output" for invalid JSON', () => {
    expect(() => parseVitestOutput('not json {')).toThrow('Failed to parse test output');
  });

  it('throws "Failed to parse test output" when JSON has no testResults key', () => {
    expect(() => parseVitestOutput(JSON.stringify({ foo: 'bar' }))).toThrow(
      'Failed to parse test output'
    );
  });

  it('throws "Failed to parse test output" for JSON null', () => {
    expect(() => parseVitestOutput('null')).toThrow('Failed to parse test output');
  });

  it('throws "Failed to parse test output" for JSON array', () => {
    expect(() => parseVitestOutput('[]')).toThrow('Failed to parse test output');
  });

  it('returns empty array when JSON is valid but has no failures', () => {
    const output = makeOutput([
      { name: absPath('utility1.test.ts'), assertions: [{ status: 'passed', title: 'ok' }] },
    ]);
    expect(parseVitestOutput(JSON.stringify(output))).toEqual([]);
  });

  it('handles full realistic 3-failing scenario', () => {
    expect(parseVitestOutput(threeFailingJson)).toEqual([
      'utility3.test.ts',
      'utility5.test.ts',
      'utility6.test.ts',
    ]);
  });
});

// ---------------------------------------------------------------------------
// runTestsAndGetFailures — uses injectable execFn for clean, isolated tests
// ---------------------------------------------------------------------------

describe('runTestsAndGetFailures', () => {
  const SAMPLE_DIR = '/fake/sample-project';

  it('resolves with failing filenames when exec returns valid JSON', async () => {
    const execFn: ExecFn = vi.fn().mockResolvedValue(threeFailingJson);
    const result = await runTestsAndGetFailures(SAMPLE_DIR, execFn);
    expect(result).toEqual(['utility3.test.ts', 'utility5.test.ts', 'utility6.test.ts']);
  });

  it('resolves with empty array when all tests pass', async () => {
    const allPassJson = JSON.stringify(
      makeOutput([
        { name: absPath('utility1.test.ts'), assertions: [{ status: 'passed', title: 'ok' }] },
        { name: absPath('utility2.test.ts'), assertions: [{ status: 'passed', title: 'ok' }] },
      ])
    );
    const execFn: ExecFn = vi.fn().mockResolvedValue(allPassJson);
    const result = await runTestsAndGetFailures(SAMPLE_DIR, execFn);
    expect(result).toEqual([]);
  });

  it('propagates "Test runner failure" from execFn', async () => {
    const execFn: ExecFn = vi.fn().mockRejectedValue(new Error('Test runner failure'));
    await expect(runTestsAndGetFailures(SAMPLE_DIR, execFn)).rejects.toThrow(
      'Test runner failure'
    );
  });

  it('throws "Failed to parse test output" when execFn returns empty string', async () => {
    const execFn: ExecFn = vi.fn().mockResolvedValue('');
    await expect(runTestsAndGetFailures(SAMPLE_DIR, execFn)).rejects.toThrow(
      'Failed to parse test output'
    );
  });

  it('throws "Failed to parse test output" when execFn returns whitespace only', async () => {
    const execFn: ExecFn = vi.fn().mockResolvedValue('   \n  ');
    await expect(runTestsAndGetFailures(SAMPLE_DIR, execFn)).rejects.toThrow(
      'Failed to parse test output'
    );
  });

  it('throws "Failed to parse test output" when execFn returns non-JSON', async () => {
    const execFn: ExecFn = vi.fn().mockResolvedValue('Error: internal crash\nat line 42');
    await expect(runTestsAndGetFailures(SAMPLE_DIR, execFn)).rejects.toThrow(
      'Failed to parse test output'
    );
  });

  it('throws "Failed to parse test output" when JSON has no testResults', async () => {
    const execFn: ExecFn = vi.fn().mockResolvedValue(JSON.stringify({ error: 'oops' }));
    await expect(runTestsAndGetFailures(SAMPLE_DIR, execFn)).rejects.toThrow(
      'Failed to parse test output'
    );
  });

  it('passes the correct command and cwd to execFn', async () => {
    const execFn: ExecFn = vi.fn().mockResolvedValue(threeFailingJson);
    await runTestsAndGetFailures(SAMPLE_DIR, execFn);
    expect(execFn).toHaveBeenCalledWith('npm test --silent -- --reporter=json', SAMPLE_DIR);
  });
});

// ---------------------------------------------------------------------------
// defaultExec — tests the child_process.exec wrapping logic
// ---------------------------------------------------------------------------

describe('defaultExec', () => {
  const FAKE_DIR = '/fake/dir';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('resolves with stdout when exec succeeds (exit 0)', async () => {
    // promisify wraps exec such that callback(null, stdout, stderr) → resolves {stdout, stderr}
    // Because our mock has no util.promisify.custom, standard promisify behaviour applies:
    // it resolves with the first non-error argument, which is stdout.
    mockExec.mockImplementation((_cmd: string, _opts: object, cb: Function) => {
      cb(null, threeFailingJson, '');
    });

    const result = await defaultExec('npm test -- --reporter=json', FAKE_DIR);
    // With standard promisify (no custom symbol), result is the first callback arg (stdout string)
    expect(typeof result).toBe('string');
    expect(result).toBe(threeFailingJson);
  });

  it('resolves with error.stdout when exec exits non-zero with JSON stdout', async () => {
    const err: any = new Error('Command failed: exit code 1');
    err.code = 1;
    err.stdout = threeFailingJson;
    err.stderr = '';

    mockExec.mockImplementation((_cmd: string, _opts: object, cb: Function) => {
      cb(err, '', '');
    });

    const result = await defaultExec('npm test -- --reporter=json', FAKE_DIR);
    expect(result).toBe(threeFailingJson);
  });

  it('throws "Test runner failure" when exec error has empty stdout', async () => {
    const err: any = new Error('Command failed');
    err.code = 1;
    err.stdout = '';
    err.stderr = 'some system error';

    mockExec.mockImplementation((_cmd: string, _opts: object, cb: Function) => {
      cb(err, '', '');
    });

    await expect(defaultExec('npm test -- --reporter=json', FAKE_DIR)).rejects.toThrow(
      'Test runner failure'
    );
  });

  it('throws "Test runner failure" when exec error has whitespace-only stdout', async () => {
    const err: any = new Error('Command failed');
    err.code = 1;
    err.stdout = '   \n  ';
    err.stderr = '';

    mockExec.mockImplementation((_cmd: string, _opts: object, cb: Function) => {
      cb(err, '', '');
    });

    await expect(defaultExec('npm test -- --reporter=json', FAKE_DIR)).rejects.toThrow(
      'Test runner failure'
    );
  });

  it('throws "Test runner failure" when exec error has no stdout property', async () => {
    // OS-level spawn failure — the error object has no stdout at all
    const err = new Error('ENOENT: npm not found');

    mockExec.mockImplementation((_cmd: string, _opts: object, cb: Function) => {
      cb(err, '', '');
    });

    await expect(defaultExec('npm test -- --reporter=json', FAKE_DIR)).rejects.toThrow(
      'Test runner failure'
    );
  });

  it('passes the correct command and cwd to exec', async () => {
    mockExec.mockImplementation((_cmd: string, _opts: object, cb: Function) => {
      cb(null, threeFailingJson, '');
    });

    await defaultExec('npm test -- --reporter=json', FAKE_DIR);

    expect(mockExec).toHaveBeenCalledWith(
      'npm test -- --reporter=json',
      expect.objectContaining({ cwd: FAKE_DIR }),
      expect.any(Function)
    );
  });
});
