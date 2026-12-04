import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { testProposedFix, getTempCopyName } from '../src/lib/temp-copy.js';

let dir: string;
const passJson = JSON.stringify({
  testResults: [{ name: 'x', status: 'passed', assertionResults: [{ status: 'passed', title: 'a' }] }],
});
const failJson = JSON.stringify({
  testResults: [{ name: 'x', status: 'failed', assertionResults: [{ status: 'failed', title: 'a' }] }],
});

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-'));
  fs.mkdirSync(path.join(dir, 'src', '__tests__'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'src', '__tests__', 'utility3.test.ts'),
    `import { f } from "../utility3";\n`
  );
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const leftovers = () => [
  ...fs.readdirSync(path.join(dir, 'src')).filter((f) => f.includes('.temp.')),
  ...fs.readdirSync(path.join(dir, 'src', '__tests__')).filter((f) => f.includes('.temp.')),
];

describe('testProposedFix', () => {
  it('names the temp file as a dotfile', () => {
    expect(getTempCopyName('utility3.ts')).toBe('.utility3.temp.ts');
  });

  it('returns true on passing tests, writes content, rewrites import, cleans up', async () => {
    let seenContent = '';
    let seenTest = '';
    let cmd = '';
    const ok = await testProposedFix('utility3.ts', 'export const f = 1;', {
      sampleProjectDir: dir,
      execFn: async (c) => {
        cmd = c;
        const [tmp] = fs.readdirSync(path.join(dir, 'src')).filter((f) => /^\.utility3\.[0-9a-f]+\.temp\.ts$/.test(f));
        const [tmpTest] = fs.readdirSync(path.join(dir, 'src', '__tests__')).filter((f) => f.endsWith('.temp.test.ts'));
        seenContent = fs.readFileSync(path.join(dir, 'src', tmp), 'utf-8');
        seenTest = fs.readFileSync(path.join(dir, 'src', '__tests__', tmpTest), 'utf-8');
        return passJson;
      },
    });
    expect(ok).toBe(true);
    expect(seenContent).toBe('export const f = 1;');
    expect(seenTest).toMatch(/"\.\.\/\.utility3\.[0-9a-f]+\.temp"/);
    expect(cmd).toMatch(/\.utility3\.[0-9a-f]+\.temp\.test\.ts/);
    expect(leftovers()).toEqual([]);
  });

  it('returns false on failing tests and cleans up', async () => {
    expect(await testProposedFix('utility3.ts', 'x', { sampleProjectDir: dir, execFn: async () => failJson })).toBe(false);
    expect(leftovers()).toEqual([]);
  });

  it('cleans up and rethrows when the runner fails', async () => {
    await expect(
      testProposedFix('utility3.ts', 'x', {
        sampleProjectDir: dir,
        execFn: async () => {
          throw new Error('Test runner failure');
        },
      })
    ).rejects.toThrow('Test runner failure');
    expect(leftovers()).toEqual([]);
  });

  it('throws on unparseable output and cleans up', async () => {
    await expect(
      testProposedFix('utility3.ts', 'x', { sampleProjectDir: dir, execFn: async () => 'nope' })
    ).rejects.toThrow('Failed to parse test output');
    expect(leftovers()).toEqual([]);
  });

  it('works end to end against the real sample project', async () => {
    const sample = path.resolve(__dirname, '../../sample-project');
    const buggy = fs.readFileSync(path.join(sample, '.original-buggy', 'utility3.ts'), 'utf-8');
    const fixed = buggy.replace('numbers[i] < max', 'numbers[i] > max');
    expect(fixed).not.toBe(buggy);
    // Record this test's own temp files by wrapping the real runner, then assert only those are gone
    // (other suites/processes may legitimately have their own temp files in the real project at the same time).
    const { defaultExec } = await import('../src/lib/vitest-runner.js');
    const mine = new Set<string>();
    const execFn = async (cmd: string, cwd: string) => {
      const m = cmd.match(/\.utility3\.[0-9a-f]+\.temp\.test\.ts/);
      if (m) mine.add(m[0]);
      return defaultExec(cmd, cwd);
    };
    expect(await testProposedFix('utility3.ts', buggy, { sampleProjectDir: sample, execFn })).toBe(false);
    expect(await testProposedFix('utility3.ts', fixed, { sampleProjectDir: sample, execFn })).toBe(true);
    expect(mine.size).toBe(2);
    for (const testName of mine) {
      expect(fs.existsSync(path.join(sample, 'src', '__tests__', testName))).toBe(false);
      expect(fs.existsSync(path.join(sample, 'src', testName.replace('.test.ts', '.ts')))).toBe(false);
    }
  }, 60000);
});
