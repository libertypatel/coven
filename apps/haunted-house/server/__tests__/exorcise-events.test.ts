/**
 * Tests for GET /exorcise/:filename/events (task 6.2).
 *
 * Requirements: 5.1
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import http from 'http';
import path from 'path';
import type { AddressInfo } from 'net';
import app from '../index.js';
import { sseManager } from '../src/lib/sse-manager.js';

const repoRoot = path.resolve(__dirname, '../../../..');
let server: http.Server;
let port: number;

beforeAll(async () => {
  vi.spyOn(process, 'cwd').mockReturnValue(repoRoot);
  server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  server.closeAllConnections?.();
  await new Promise<void>((r) => server.close(() => r()));
  vi.restoreAllMocks();
});

function open(p: string): Promise<{ req: http.ClientRequest; res: http.IncomingMessage }> {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path: p }, (res) => resolve({ req, res }));
    req.on('error', reject);
  });
}

async function waitFor(cond: () => boolean) {
  for (let i = 0; i < 100 && !cond(); i++) await new Promise((r) => setTimeout(r, 20));
}

describe('GET /exorcise/:filename/events', () => {
  it('returns 404 for an unknown filename', async () => {
    const { res } = await open('/exorcise/missing.ts/events');
    expect(res.statusCode).toBe(404);
    res.resume();
  });

  it('returns 404 for a test file', async () => {
    const { res } = await open('/exorcise/utility1.test.ts/events');
    expect(res.statusCode).toBe(404);
    res.resume();
  });

  it('sets SSE headers, registers the client, and cleans up on disconnect', async () => {
    const { req, res } = await open('/exorcise/utility1.ts/events');
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/event-stream');
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.headers['connection']).toBe('keep-alive');

    await waitFor(() => sseManager.count('utility1.ts') === 1);
    expect(sseManager.count('utility1.ts')).toBe(1);

    const chunk = new Promise<string>((r) => res.once('data', (d) => r(String(d))));
    sseManager.broadcast('utility1.ts', { type: 'ping' });
    expect(await chunk).toContain('data: {"type":"ping"}');

    req.destroy();
    await waitFor(() => sseManager.count('utility1.ts') === 0);
    expect(sseManager.count('utility1.ts')).toBe(0);
  });
});
