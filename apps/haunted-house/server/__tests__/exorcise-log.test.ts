/**
 * Tests for GET /exorcise/:filename/log (task 7.3).
 *
 * Requirements: 6.2, 6.3
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import request from 'supertest';
import path from 'path';
import app from '../index.js';
import { replayStorage } from '../src/lib/log-store.js';

const repoRoot = path.resolve(__dirname, '../../../..');

beforeAll(() => {
  vi.spyOn(process, 'cwd').mockReturnValue(repoRoot);
});

afterAll(() => {
  vi.restoreAllMocks();
});

beforeEach(() => {
  replayStorage.clear();
});

describe('GET /exorcise/:filename/log', () => {
  it('returns the stored events as a JSON array', async () => {
    const events = [
      { type: 'agent_started', agent: 'fixer' },
      { type: 'vote', agent: 'verifier', approved: true },
    ] as any;
    replayStorage.storeLog('utility3.ts', events);

    const res = await request(app).get('/exorcise/utility3.ts/log');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(events);
  });

  it('returns 404 with an error body when no log is stored', async () => {
    const res = await request(app).get('/exorcise/utility3.ts/log');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'No log found' });
  });

  it('returns 404 for an unknown filename even if a log exists under it', async () => {
    replayStorage.storeLog('nope.ts', [] as any);
    const res = await request(app).get('/exorcise/nope.ts/log');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'File not found' });
  });

  it('returns 200 with an empty array for an empty stored log', async () => {
    replayStorage.storeLog('utility3.ts', []);
    const res = await request(app).get('/exorcise/utility3.ts/log');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});
