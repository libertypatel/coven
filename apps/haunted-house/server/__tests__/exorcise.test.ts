/**
 * Tests for POST /exorcise/:filename (tasks 5.1, 5.6).
 *
 * Requirements: 4.1-4.13
 */

import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, vi } from 'vitest';
import request from 'supertest';
import path from 'path';
import app from '../index.js';
import fs from 'fs/promises';
import os from 'os';
import http from 'http';
import type { AddressInfo } from 'net';
import { sseManager } from '../src/lib/sse-manager.js';
import { isValidSourceFilename, getSampleProjectDir, exorciseOverrides } from '../src/routes/exorcise.js';
import { replayStorage } from '../src/lib/log-store.js';
import { initializeLLMProvider, resetLLMProvider } from '../src/lib/llm-provider.js';

// The routes resolve the sample project relative to the repo root (process.cwd()).
const repoRoot = path.resolve(__dirname, '../../../..');
let srcDir = '';

beforeAll(() => {
  vi.spyOn(process, 'cwd').mockReturnValue(repoRoot);
  srcDir = path.join(getSampleProjectDir(), 'src');
});

afterAll(() => {
  vi.restoreAllMocks();
});

describe('isValidSourceFilename', () => {
  it('accepts known source files', () => {
    expect(isValidSourceFilename('utility3.ts', srcDir)).toBe(true);
  });

  it.each([
    '',
    'missing.ts',
    'utility3.test.ts',
    'utility3.js',
    '../package.json',
    '../src/utility3.ts',
    '..\\utility3.ts',
    'a/utility3.ts',
    '.utility3.temp.ts',
    'utility3.ts\0',
    '__tests__',
  ])('rejects %j', (name) => {
    expect(isValidSourceFilename(name, srcDir)).toBe(false);
  });
});

describe('POST /exorcise/:filename', () => {
  it('returns 404 for a nonexistent file', async () => {
    const res = await request(app).post('/exorcise/nope.ts');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'File not found' });
  });

  it('returns 404 for a non-.ts file', async () => {
    const res = await request(app).post('/exorcise/package.json');
    expect(res.status).toBe(404);
  });

  it('returns 404 for a test file', async () => {
    const res = await request(app).post('/exorcise/utility3.test.ts');
    expect(res.status).toBe(404);
  });

  it('returns 404 for encoded path traversal', async () => {
    const res = await request(app).post('/exorcise/..%2Fpackage.json');
    expect(res.status).toBe(404);
  });
});

describe('POST /exorcise/:filename workflow (temp sample project)', () => {
  const passJson = JSON.stringify({ testResults: [{ status: 'passed', assertionResults: [{ status: 'passed' }] }] });
  const failJson = JSON.stringify({ testResults: [{ status: 'failed', assertionResults: [{ status: 'failed' }] }] });
  const realSrc = path.join(repoRoot, 'apps/haunted-house/sample-project/src');
  let tmpRoot = '';
  let tmpSrc = '';
  let original = '';
  const savedEnv = { ...process.env };

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'exorcise-route-'));
    const sample = path.join(tmpRoot, 'apps/haunted-house/sample-project');
    tmpSrc = path.join(sample, 'src');
    await fs.mkdir(path.join(tmpSrc, '__tests__'), { recursive: true });
    for (const f of ['utility3.ts']) await fs.copyFile(path.join(realSrc, f), path.join(tmpSrc, f));
    await fs.copyFile(
      path.join(realSrc, '__tests__/utility3.test.ts'),
      path.join(tmpSrc, '__tests__/utility3.test.ts'),
    );
    original = await fs.readFile(path.join(tmpSrc, 'utility3.ts'), 'utf-8');
    vi.spyOn(process, 'cwd').mockReturnValue(tmpRoot);
    delete process.env.LLM_API_KEY;
    resetLLMProvider();
    initializeLLMProvider();
    replayStorage.clear();
  });

  afterEach(async () => {
    exorciseOverrides.options = undefined;
    process.env = { ...savedEnv };
    resetLLMProvider();
    await fs.rm(tmpRoot, { recursive: true, force: true });
    vi.spyOn(process, 'cwd').mockReturnValue(repoRoot);
  });

  it('approves, overwrites the temp file and stores the log when tests pass', async () => {
    exorciseOverrides.options = { execFn: async () => passJson };
    const res = await request(app).post('/exorcise/utility3.ts');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'approved', hasGhost: false });
    expect(await fs.readFile(path.join(tmpSrc, 'utility3.ts'), 'utf-8')).not.toBe(original);
    expect(replayStorage.getLog('utility3.ts')?.length).toBeGreaterThan(0);
  });

  it('rejects and leaves the file unchanged when tests fail', async () => {
    exorciseOverrides.options = { execFn: async () => failJson };
    const res = await request(app).post('/exorcise/utility3.ts');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'rejected', hasGhost: true });
    expect(await fs.readFile(path.join(tmpSrc, 'utility3.ts'), 'utf-8')).toBe(original);
  });

  it('returns 500 with a safe message when the test runner fails', async () => {
    exorciseOverrides.options = {
      execFn: async () => {
        throw new Error('secret /internal/path');
      },
    };
    const res = await request(app).post('/exorcise/utility3.ts');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Internal server error' });
    expect(await fs.readFile(path.join(tmpSrc, 'utility3.ts'), 'utf-8')).toBe(original);
  });

  it('stores the full log including vote events, available once the response arrives', async () => {
    exorciseOverrides.options = { execFn: async () => passJson };
    const res = await request(app).post('/exorcise/utility3.ts');
    expect(res.status).toBe(200);
    const types = replayStorage.getLog('utility3.ts')!.map((e) => e.type);
    expect(types).toContain('agent-message');
    expect(types).toContain('vote-cast');
    expect(types).toContain('vote-result');
  });

  it('stores the log for a rejected exorcism too', async () => {
    exorciseOverrides.options = { execFn: async () => failJson };
    await request(app).post('/exorcise/utility3.ts');
    expect(replayStorage.getLog('utility3.ts')!.map((e) => e.type)).toContain('vote-result');
  });

  it('overwrites the previous log for the file on a new exorcism', async () => {
    replayStorage.storeLog('utility3.ts', [{ type: 'error', message: 'stale' } as never]);
    exorciseOverrides.options = { execFn: async () => failJson };
    await request(app).post('/exorcise/utility3.ts');
    const log = replayStorage.getLog('utility3.ts')!;
    expect(JSON.stringify(log)).not.toContain('stale');
    const first = log.length;
    await request(app).post('/exorcise/utility3.ts');
    expect(replayStorage.getLog('utility3.ts')!.length).toBe(first);
  });

  it('stores the events captured before a failure (500)', async () => {
    exorciseOverrides.options = {
      execFn: async () => {
        throw new Error('boom');
      },
    };
    const res = await request(app).post('/exorcise/utility3.ts');
    expect(res.status).toBe(500);
    const log = replayStorage.getLog('utility3.ts');
    expect(log!.length).toBeGreaterThan(0);
    expect(log!.map((e) => e.type)).not.toContain('vote-result');
  });

  it('streams Coven events to a connected SSE client while POST runs (6.3)', async () => {
    exorciseOverrides.options = { execFn: async () => passJson };
    const server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const port = (server.address() as AddressInfo).port;
    let body = '';
    const sseReq = http.get({ host: '127.0.0.1', port, path: '/exorcise/utility3.ts/events' }, (res) => {
      res.setEncoding('utf8');
      res.on('data', (c) => (body += c));
    });
    try {
      while (sseManager.count('utility3.ts') === 0) await new Promise((r) => setTimeout(r, 10));
      const post = await request(`http://127.0.0.1:${port}`).post('/exorcise/utility3.ts');
      expect(post.status).toBe(200);
      await new Promise((r) => setTimeout(r, 100));
      const payloads = [...body.matchAll(/event: message\ndata: (.*)\n\n/g)].map((m) => JSON.parse(m[1]));
      const types = payloads.map((p) => p.type);
      expect(types).toContain('agent-message');
      expect(types).toContain('vote-cast');
      expect(types).toContain('vote-result');
      expect(payloads.length).toBe(replayStorage.getLog('utility3.ts')!.length);
    } finally {
      sseReq.destroy();
      server.closeAllConnections?.();
      await new Promise((r) => server.close(r));
    }
  });

  it('continues to completion and stores the log when the SSE client disconnects mid-exorcism (5.9)', async () => {
    exorciseOverrides.options = {
      execFn: async () => {
        await new Promise((r) => setTimeout(r, 200));
        return passJson;
      },
    };
    const server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const port = (server.address() as AddressInfo).port;
    const sseReq = http.get({ host: '127.0.0.1', port, path: '/exorcise/utility3.ts/events' }, (res) => res.resume());
    sseReq.on('error', () => {});
    try {
      while (sseManager.count('utility3.ts') === 0) await new Promise((r) => setTimeout(r, 10));
      const post = request(`http://127.0.0.1:${port}`).post('/exorcise/utility3.ts').then((r) => r);
      await new Promise((r) => setTimeout(r, 50));
      sseReq.destroy();
      for (let i = 0; i < 100 && sseManager.count('utility3.ts') > 0; i++) await new Promise((r) => setTimeout(r, 10));
      expect(sseManager.count('utility3.ts')).toBe(0);
      const r = await post;
      expect(r.status).toBe(200);
      expect(replayStorage.getLog('utility3.ts')!.map((e) => e.type)).toContain('vote-result');
    } finally {
      sseReq.destroy();
      server.closeAllConnections?.();
      await new Promise((r) => server.close(r));
    }
  });

  async function runWithSse(): Promise<{ status: number; body: string; ended: boolean; logAtDone: number | undefined }> {
    const server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const port = (server.address() as AddressInfo).port;
    let body = '';
    let ended = false;
    let logAtDone: number | undefined;
    const sseReq = http.get({ host: '127.0.0.1', port, path: '/exorcise/utility3.ts/events' }, (res) => {
      res.setEncoding('utf8');
      res.on('data', (c) => {
        body += c;
        if (logAtDone === undefined && body.includes('event: done')) {
          logAtDone = replayStorage.getLog('utility3.ts')?.length;
        }
      });
      res.on('end', () => (ended = true));
    });
    try {
      while (sseManager.count('utility3.ts') === 0) await new Promise((r) => setTimeout(r, 10));
      const post = await request(`http://127.0.0.1:${port}`).post('/exorcise/utility3.ts');
      for (let i = 0; i < 100 && !ended; i++) await new Promise((r) => setTimeout(r, 10));
      return { status: post.status, body, ended, logAtDone };
    } finally {
      sseReq.destroy();
      server.closeAllConnections?.();
      await new Promise((r) => server.close(r));
    }
  }

  it('sends done {hasGhost:false} after the log is stored and closes the stream on approval', async () => {
    exorciseOverrides.options = { execFn: async () => passJson };
    const r = await runWithSse();
    expect(r.status).toBe(200);
    expect(r.ended).toBe(true);
    expect(r.body.trimEnd().endsWith('event: done\ndata: {"hasGhost":false}')).toBe(true);
    expect(r.logAtDone).toBe(replayStorage.getLog('utility3.ts')!.length);
    expect(sseManager.count('utility3.ts')).toBe(0);
  });

  it('sends done {hasGhost:true} and closes the stream on rejection', async () => {
    exorciseOverrides.options = { execFn: async () => failJson };
    const r = await runWithSse();
    expect(r.ended).toBe(true);
    expect(r.body.trimEnd().endsWith('event: done\ndata: {"hasGhost":true}')).toBe(true);
  });

  it('sends done {hasGhost:true} and closes the stream when the exorcism errors', async () => {
    exorciseOverrides.options = {
      execFn: async () => {
        throw new Error('boom');
      },
    };
    const r = await runWithSse();
    expect(r.status).toBe(500);
    expect(r.ended).toBe(true);
    expect(r.body.trimEnd().endsWith('event: done\ndata: {"hasGhost":true}')).toBe(true);
    expect(r.logAtDone).toBe(replayStorage.getLog('utility3.ts')!.length);
    expect(sseManager.count('utility3.ts')).toBe(0);
  });

  it('returns 409 for a concurrent exorcism of the same file', async () => {
    let release!: (v: string) => void;
    exorciseOverrides.options = { execFn: () => new Promise<string>((r) => (release = r)) };
    const first = request(app).post('/exorcise/utility3.ts').then((r) => r);
    while (!release) await new Promise((r) => setTimeout(r, 10));
    const second = await request(app).post('/exorcise/utility3.ts');
    expect(second.status).toBe(409);
    release(passJson);
    expect((await first).status).toBe(200);
  });
});
