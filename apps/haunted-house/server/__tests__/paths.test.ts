import { describe, it, expect, afterEach, vi } from 'vitest';
import os from 'os';
import path from 'path';
import { resolveSampleProjectDir } from '../src/lib/paths';

const SAMPLE = path.resolve(__dirname, '../../sample-project');

describe('resolveSampleProjectDir', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves relative to the module when cwd is the server directory', () => {
    vi.spyOn(process, 'cwd').mockReturnValue(path.resolve(__dirname, '..'));
    expect(resolveSampleProjectDir()).toBe(SAMPLE);
  });

  it('resolves relative to the module when cwd is unrelated', () => {
    vi.spyOn(process, 'cwd').mockReturnValue(os.tmpdir());
    expect(resolveSampleProjectDir()).toBe(SAMPLE);
  });

  it('prefers <cwd>/apps/haunted-house/sample-project when it exists', () => {
    vi.spyOn(process, 'cwd').mockReturnValue(path.resolve(__dirname, '../../../..'));
    expect(resolveSampleProjectDir()).toBe(SAMPLE);
  });
});
