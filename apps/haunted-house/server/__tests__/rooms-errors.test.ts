/**
 * Unit tests for GET /rooms error handling (task 3.6).
 *
 * Requirements: 2.4, 2.8
 *
 * Covers three error paths:
 *   1. File system failure (fs.readdirSync throws)        → HTTP 500 { error: "Failed to scan files" }
 *   2. Test runner OS/spawn failure                       → HTTP 500 { error: "Failed to run tests" }
 *   3. JSON parse error on Vitest output                  → HTTP 500 { error: "Failed to parse test output" }
 *
 * Also verifies the success path returns HTTP 200 with a room array.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// ---------------------------------------------------------------------------
// Hoist mocks before any imports that load the route modules.
// vi.mock() is hoisted automatically by Vitest, but we still declare them
// before the app import so they are resolved first.
// ---------------------------------------------------------------------------

vi.mock('../src/lib/vitest-runner.js', () => ({
  runTestsAndGetFailures: vi.fn(),
}));

vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>();
  return {
    ...actual,
    default: {
      ...actual,
      existsSync: vi.fn(),
      readdirSync: vi.fn(),
      readFileSync: vi.fn(),
    },
  };
});

// Import app AFTER mocks are declared.
import app from '../index.js';
import fs from 'fs';
import { runTestsAndGetFailures } from '../src/lib/vitest-runner.js';

const mockExistsSync = vi.mocked(fs.existsSync);
const mockReaddirSync = vi.mocked(fs.readdirSync);
const mockReadFileSync = vi.mocked(fs.readFileSync);
const mockRunTests = vi.mocked(runTestsAndGetFailures);

// ---------------------------------------------------------------------------
// Default "happy path" stubs — individual tests override as needed.
// ---------------------------------------------------------------------------

function setupHappyPath(filenames: string[] = ['utility1.ts']) {
  mockExistsSync.mockReturnValue(true);
  mockReaddirSync.mockReturnValue(filenames as any);
  mockReadFileSync.mockReturnValue('export const x = 1;\n' as any);
  mockRunTests.mockResolvedValue([]);
}

beforeEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// 1. File system failure
// ---------------------------------------------------------------------------

describe('GET /rooms — file system failure (Requirement 2.8)', () => {
  it('returns HTTP 500 with error "Failed to scan files" when readdirSync throws', async () => {
    mockExistsSync.mockReturnValue(true);
    mockReaddirSync.mockImplementation(() => {
      throw new Error('EACCES: permission denied, scandir');
    });

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ error: 'Failed to scan files' });
  });

  it('returns HTTP 500 with error "Failed to scan files" when readFileSync throws', async () => {
    // File list succeeds, but reading a file fails
    mockExistsSync.mockReturnValue(true);
    mockReaddirSync.mockReturnValue(['utility1.ts'] as any);
    mockRunTests.mockResolvedValue([]);
    mockReadFileSync.mockImplementation(() => {
      throw new Error('ENOENT: no such file or directory');
    });

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ error: 'Failed to scan files' });
  });
});

// ---------------------------------------------------------------------------
// 2. Test runner failure
// ---------------------------------------------------------------------------

describe('GET /rooms — test runner failure (Requirement 2.8)', () => {
  it('returns HTTP 500 with error "Failed to run tests" when exec reports a spawn/OS error', async () => {
    setupHappyPath();
    mockRunTests.mockRejectedValue(new Error('Test runner failure'));

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ error: 'Failed to run tests' });
  });

  it('returns HTTP 500 with error "Failed to run tests" for any non-parse error from runTestsAndGetFailures', async () => {
    setupHappyPath();
    mockRunTests.mockRejectedValue(new Error('spawn npm ENOENT'));

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ error: 'Failed to run tests' });
  });
});

// ---------------------------------------------------------------------------
// 3. JSON parse error
// ---------------------------------------------------------------------------

describe('GET /rooms — JSON parse error on Vitest output (Requirement 2.4)', () => {
  it('returns HTTP 500 with error "Failed to parse test output" when runTestsAndGetFailures throws that message', async () => {
    setupHappyPath();
    mockRunTests.mockRejectedValue(new Error('Failed to parse test output'));

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ error: 'Failed to parse test output' });
  });

  it('does not return "Failed to run tests" when the error message is "Failed to parse test output"', async () => {
    setupHappyPath();
    mockRunTests.mockRejectedValue(new Error('Failed to parse test output'));

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(500);
    expect(res.body.error).not.toBe('Failed to run tests');
  });
});

// ---------------------------------------------------------------------------
// 4. Success path
// ---------------------------------------------------------------------------

describe('GET /rooms — success path (Requirements 2.1, 2.6, 2.7)', () => {
  it('returns HTTP 200 with a room array when files are readable and Vitest succeeds', async () => {
    setupHappyPath(['utility1.ts', 'utility2.ts']);

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(2);
  });

  it('each room object contains filename, lineCount, complexityScore, and hasGhost', async () => {
    setupHappyPath(['utility1.ts']);

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(200);
    const room = res.body[0];
    expect(room).toHaveProperty('filename', 'utility1.ts');
    expect(typeof room.lineCount).toBe('number');
    expect(typeof room.complexityScore).toBe('number');
    expect(typeof room.hasGhost).toBe('boolean');
  });

  it('sets hasGhost=true for a file whose test file appears in failing results', async () => {
    setupHappyPath(['utility3.ts']);
    mockRunTests.mockResolvedValue(['utility3.test.ts']);

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(200);
    expect(res.body[0].hasGhost).toBe(true);
  });

  it('sets hasGhost=false for a file whose test file has no failures', async () => {
    setupHappyPath(['utility1.ts']);
    mockRunTests.mockResolvedValue([]); // no failing tests

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(200);
    expect(res.body[0].hasGhost).toBe(false);
  });

  it('returns HTTP 200 with an empty array when src/ does not exist', async () => {
    // existsSync returns false → getAllSourceFiles returns [] → early return
    mockExistsSync.mockReturnValue(false);

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('ignores test files that have no matching source file', async () => {
    setupHappyPath(['utility1.ts']);
    // ghost for utility3 but only utility1 is in the source list
    mockRunTests.mockResolvedValue(['utility3.test.ts']);

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(200);
    expect(res.body[0].filename).toBe('utility1.ts');
    expect(res.body[0].hasGhost).toBe(false);
  });
});
