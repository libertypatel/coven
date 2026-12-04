/**
 * Integration tests for server error scenarios (task 11.3).
 *
 * Requirements: 2.4, 2.8, 4.11, 5.10, 6.3
 *
 * Drives the real express app through supertest against a temporary copy of
 * the sample project (the real sample-project/src is never touched).
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, vi } from 'vitest';
import request from 'supertest';
import path from 'path';
import os from 'os';
import http from 'http';
import fs from 'fs/promises';
import type { AddressInfo } from 'net';
import type { ChatProvider } from '@coven/coven';

// Injectable seams (hoisted so the vi.mock factories can read them).
const seams = vi.hoisted(() => ({
  roomsExec: undefined as undefined | ((cmd: string, cwd: string) => Promise<string>),
  provider: undefined as undefined | { chat: (s: string, m: unknown[]) => Promise<string> },
}));

// Run the real runner/parser for GET /rooms, but with an injected exec function.
vi.mock('../src/lib/vitest-runner.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/vitest-runner.js')>();
  return {
    ...actual,
    runTestsAndGetFailures: (dir: string) =>
      actual.runTestsAndGetFailures(dir, seams.roomsExec ?? actual.defaultExec),
  };
});

// Allow a test to substitute a failing LLM provider for the exorcism agents.
vi.mock('../src/lib/llm-provider.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/llm-provider.js')>();
  return {
    ...actual,
    getLLMProvider: () => (seams.provider as ChatProvider | undefined) ?? actual.getLLMProvider(),
  };
});

import app from '../index.js';
import { exorciseOverrides } from '../src/routes/exorcise.js';
import { replayStorage } from '../src/lib/log-store.js';
import { sseManager } from '../src/lib/sse-manager.js';
import { initializeLLMProvider, resetLLMProvider } from '../src/lib/llm-provider.js';

const repoRoot = path.resolve(__dirname, '../../../..');
const realSrc = path.join(repoRoot, 'apps/haunted-house/sample-project/src');
const passJson = JSON.stringify({ testResults: [{ status: 'passed', assertionResults: [{ status: 'passed' }] }] });
const failJson = JSON.stringify({ testResults: [{ status: 'failed', assertionResults: [{ status: 'failed' }] }] });

let tmpRoot = '';
let tmpSrc = '';
let original = '';
const savedEnv = { ...process.env };

/** Asserts an error body leaks no stack trace, absolute path, or internal message. */
function expectSafeBody(body: unknown) {
  const text = JSON.stringify(body);
  expect(text).not.toMatch(/\n\s+at |\.ts:\d+|node_modules|\/Users\/|\/tmp\/|\/var\/|secret/i);
  expect(Object.keys(body as object)).toEqual(['error']);
}

async function tempLeftovers(): Promise<string[]> {
  const all = [...(await fs.readdir(tmpSrc)), ...(await fs.readdir(path.join(tmpSrc, '__tests__')))];
  return all.filter((f) => f.includes('.temp.'));
}

beforeAll(() => {
  vi.spyOn(process, 'cwd').mockReturnValue(repoRoot);
});

afterAll(() => {
  vi.restoreAllMocks();
});

beforeEach(async () => {
  tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'error-scenarios-'));
  tmpSrc = path.join(tmpRoot, 'apps/haunted-house/sample-project/src');
  await fs.mkdir(path.join(tmpSrc, '__tests__'), { recursive: true });
  await fs.copyFile(path.join(realSrc, 'utility3.ts'), path.join(tmpSrc, 'utility3.ts'));
  await fs.copyFile(path.join(realSrc, '__tests__/utility3.test.ts'), path.join(tmpSrc, '__tests__/utility3.test.ts'));
  original = await fs.readFile(path.join(tmpSrc, 'utility3.ts'), 'utf-8');
  vi.spyOn(process, 'cwd').mockReturnValue(tmpRoot);
  delete process.env.LLM_API_KEY;
  resetLLMProvider();
  initializeLLMProvider();
  replayStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  seams.roomsExec = undefined;
  seams.provider = undefined;
  exorciseOverrides.options = undefined;
  process.env = { ...savedEnv };
  resetLLMProvider();
  await fs.rm(tmpRoot, { recursive: true, force: true });
  vi.spyOn(process, 'cwd').mockReturnValue(repoRoot);
});

describe('GET /rooms errors (2.4, 2.8)', () => {
  it.each([
    ['not JSON', 'definitely not json {'],
    ['empty output', ''],
    ['JSON without testResults', '{"foo":1}'],
  ])('returns 500 "Failed to parse test output" for %s', async (_n, out) => {
    seams.roomsExec = async () => out;
    const res = await request(app).get('/rooms');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Failed to parse test output' });
    expectSafeBody(res.body);
  });

  it('returns 500 "Failed to run tests" when the runner cannot spawn', async () => {
    seams.roomsExec = async () => {
      throw new Error('spawn ENOENT /secret/bin');
    };
    const res = await request(app).get('/rooms');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Failed to run tests' });
    expectSafeBody(res.body);
  });

  it('returns 500 "Failed to scan files" when src/ is missing', async () => {
    // Replace src/ with a regular file so readdir fails with ENOTDIR.
    await fs.rm(tmpSrc, { recursive: true, force: true });
    await fs.writeFile(tmpSrc, 'not a directory');
    seams.roomsExec = async () => passJson;
    const res = await request(app).get('/rooms');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Failed to scan files');
    expectSafeBody(res.body);
  });
});

describe('invalid filenames and unknown routes (4.11, 5.10, 6.3)', () => {
  const badNames = [
    'nope.ts',
    'utility3.test.ts',
    'package.json',
    '.utility3.temp.ts',
    '..%2Fpackage.json',
    '..%2F..%2Fetc%2Fpasswd',
    '%2e%2e%2futility3.ts',
    'utility3.ts%00',
    '..%5Cutility3.ts',
  ];

  it.each(badNames)('POST /exorcise/%s -> 404 File not found, nothing started', async (name) => {
    const res = await request(app).post(`/exorcise/${name}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'File not found' });
    expectSafeBody(res.body);
    expect(await fs.readFile(path.join(tmpSrc, 'utility3.ts'), 'utf-8')).toBe(original);
    expect(await tempLeftovers()).toEqual([]);
  });

  it.each(badNames)('GET /exorcise/%s/log -> 404 File not found', async (name) => {
    const res = await request(app).get(`/exorcise/${name}/log`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'File not found' });
  });

  it.each(['nope.ts', 'utility3.test.ts', '..%2Fpackage.json'])(
    'GET /exorcise/%s/events -> 404 for an invalid file',
    async (name) => {
      const res = await request(app).get(`/exorcise/${name}/events`);
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: 'File not found' });
    },
  );

  it('GET log for a valid file that was never exorcised -> 404 No log found', async () => {
    const res = await request(app).get('/exorcise/utility3.ts/log');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'No log found' });
  });

  it('accepts an SSE connection with no active exorcism (no 404)', async () => {
    const server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const port = (server.address() as AddressInfo).port;
    let status = 0;
    let contentType = '';
    const req = http.get({ host: '127.0.0.1', port, path: '/exorcise/utility3.ts/events' }, (res) => {
      status = res.statusCode ?? 0;
      contentType = String(res.headers['content-type']);
      res.resume();
    });
    try {
      for (let i = 0; i < 200 && sseManager.count('utility3.ts') === 0; i++) await new Promise((r) => setTimeout(r, 10));
      expect(sseManager.count('utility3.ts')).toBe(1);
      expect(status).toBe(200);
      expect(contentType).toContain('text/event-stream');
    } finally {
      req.destroy();
      server.closeAllConnections?.();
      await new Promise((r) => server.close(r));
    }
  });

  it.each([
    ['GET', '/nonexistent'],
    ['POST', '/nonexistent'],
    ['GET', '/exorcise'],
    ['GET', '/exorcise/utility3.ts'],
    ['POST', '/exorcise/utility3.ts/log'],
    ['POST', '/rooms'],
  ])('%s %s -> 404 JSON', async (method, url) => {
    const res = await (request(app) as any)[method.toLowerCase()](url);
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.error).toBeTruthy();
    expectSafeBody(res.body);
  });
});

describe('malformed requests', () => {
  it('returns 500 generic JSON for malformed JSON bodies without leaking details', async () => {
    const res = await request(app)
      .post('/exorcise/utility3.ts')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expectSafeBody(res.body);
    expect(await fs.readFile(path.join(tmpSrc, 'utility3.ts'), 'utf-8')).toBe(original);
  });
});

describe('failed exorcisms (4.11, 5.10)', () => {
  const failingProvider = (failAfter: number) => {
    let calls = 0;
    return {
      chat: async () => {
        calls += 1;
        if (calls > failAfter) throw new Error('LLM exploded: key sk-secret at /secret/path');
        return 'partial agent output';
      },
    };
  };

  it('LLM failure on the first call -> 500 generic, file untouched, no temp files', async () => {
    seams.provider = failingProvider(0);
    exorciseOverrides.options = { execFn: async () => passJson };
    const res = await request(app).post('/exorcise/utility3.ts');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Internal server error' });
    expectSafeBody(res.body);
    expect(await fs.readFile(path.join(tmpSrc, 'utility3.ts'), 'utf-8')).toBe(original);
    expect(await tempLeftovers()).toEqual([]);
  });

  it('LLM failure mid-run stores the partial log and signals done {hasGhost:true}', async () => {
    seams.provider = failingProvider(1);
    exorciseOverrides.options = { execFn: async () => passJson };
    const server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const port = (server.address() as AddressInfo).port;
    let body = '';
    let ended = false;
    const sse = http.get({ host: '127.0.0.1', port, path: '/exorcise/utility3.ts/events' }, (res) => {
      res.setEncoding('utf8');
      res.on('data', (c) => (body += c));
      res.on('end', () => (ended = true));
    });
    try {
      for (let i = 0; i < 200 && sseManager.count('utility3.ts') === 0; i++) await new Promise((r) => setTimeout(r, 10));
      const post = await request(`http://127.0.0.1:${port}`).post('/exorcise/utility3.ts');
      for (let i = 0; i < 100 && !ended; i++) await new Promise((r) => setTimeout(r, 10));
      expect(post.status).toBe(500);
      expect(post.body).toEqual({ error: 'Internal server error' });
      expect(ended).toBe(true);
      expect(body.trimEnd().endsWith('event: done\ndata: {"hasGhost":true}')).toBe(true);
      // Note: the Coven `error` event intentionally relays the agent's message
      // to the SeanceLog; only HTTP error bodies are sanitized.
    } finally {
      sse.destroy();
      server.closeAllConnections?.();
      await new Promise((r) => server.close(r));
    }
    const log = await request(app).get('/exorcise/utility3.ts/log');
    expect(log.status).toBe(200);
    expect(log.body.length).toBeGreaterThan(0);
    expect(log.body.map((e: { type: string }) => e.type)).toContain('error');
    expect(await fs.readFile(path.join(tmpSrc, 'utility3.ts'), 'utf-8')).toBe(original);
  });

  it('a rejected vote returns 200 rejected, file untouched, temp files removed', async () => {
    exorciseOverrides.options = { execFn: async () => failJson };
    const res = await request(app).post('/exorcise/utility3.ts');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'rejected', hasGhost: true });
    expect(await fs.readFile(path.join(tmpSrc, 'utility3.ts'), 'utf-8')).toBe(original);
    expect(await tempLeftovers()).toEqual([]);
  });

  it('removes temp files when the test runner fails or returns unparsable output', async () => {
    for (const execFn of [
      async () => {
        throw new Error('runner crashed');
      },
      async () => 'not json',
    ]) {
      exorciseOverrides.options = { execFn };
      const res = await request(app).post('/exorcise/utility3.ts');
      expect(res.status).toBe(500);
      expectSafeBody(res.body);
      expect(await tempLeftovers()).toEqual([]);
      expect(await fs.readFile(path.join(tmpSrc, 'utility3.ts'), 'utf-8')).toBe(original);
    }
  });

  it('a failed exorcism does not leave the file in progress (next POST is not 409)', async () => {
    exorciseOverrides.options = {
      execFn: async () => {
        throw new Error('boom');
      },
    };
    expect((await request(app).post('/exorcise/utility3.ts')).status).toBe(500);
    exorciseOverrides.options = { execFn: async () => passJson };
    const second = await request(app).post('/exorcise/utility3.ts');
    expect(second.status).toBe(200);
    expect(second.body).toEqual({ status: 'approved', hasGhost: false });
  });

  it('a failed exorcism after a successful one replaces the stored log', async () => {
    exorciseOverrides.options = { execFn: async () => passJson };
    await request(app).post('/exorcise/utility3.ts');
    expect(replayStorage.getLog('utility3.ts')!.map((e) => e.type)).toContain('vote-result');
    await fs.writeFile(path.join(tmpSrc, 'utility3.ts'), original, 'utf-8');
    exorciseOverrides.options = {
      execFn: async () => {
        throw new Error('boom');
      },
    };
    expect((await request(app).post('/exorcise/utility3.ts')).status).toBe(500);
    expect(replayStorage.getLog('utility3.ts')!.map((e) => e.type)).not.toContain('vote-result');
  });
});
