/**
 * Integration tests for GET /rooms — hasGhost field (task 3.5).
 *
 * Requirements: 2.5, 2.6
 *
 * Verifies that the ghost mapping logic correctly sets `hasGhost` on each
 * Room object based on which test files report failing assertions.
 *
 * Strategy:
 * - Mock `vitest-runner.ts` so we can control which test files are "failing"
 *   without spawning a real Vitest process.
 * - Mock `fs` so we control the source file list without touching the
 *   real sample-project directory.
 * - Drive the endpoint through supertest to test the full request/response
 *   path.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

// ---------------------------------------------------------------------------
// Hoist mocks before any imports that load the route modules.
// vi.mock() is hoisted automatically by Vitest.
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

// Import app and mocked modules AFTER mock declarations.
import app from '../index.js';
import fs from 'fs';
import { runTestsAndGetFailures } from '../src/lib/vitest-runner.js';

const mockExistsSync = vi.mocked(fs.existsSync);
const mockReaddirSync = vi.mocked(fs.readdirSync);
const mockReadFileSync = vi.mocked(fs.readFileSync);
const mockRunTests = vi.mocked(runTestsAndGetFailures);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Stub the file-system to return the given source file list. */
function setupSourceFiles(filenames: string[]) {
  mockExistsSync.mockReturnValue(true);
  mockReaddirSync.mockReturnValue(filenames as any);
  // Return minimal valid TypeScript content so line/complexity counts are >0
  mockReadFileSync.mockReturnValue('export const x = 1;\n' as any);
}

beforeEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Core ghost-mapping scenarios (Requirements 2.5, 2.6)
// ---------------------------------------------------------------------------

describe('GET /rooms — ghost mapping (Requirements 2.5, 2.6)', () => {
  it('sets hasGhost: true for utility3, utility5, utility6 and false for the rest', async () => {
    // Arrange: all 6 source files; 3 have failing tests
    setupSourceFiles([
      'utility1.ts',
      'utility2.ts',
      'utility3.ts',
      'utility4.ts',
      'utility5.ts',
      'utility6.ts',
    ]);
    mockRunTests.mockResolvedValue([
      'utility3.test.ts',
      'utility5.test.ts',
      'utility6.test.ts',
    ]);

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(200);

    const ghostMap: Record<string, boolean> = {};
    for (const room of res.body as Array<{ filename: string; hasGhost: boolean }>) {
      ghostMap[room.filename] = room.hasGhost;
    }

    // Files with planted bugs → haunted
    expect(ghostMap['utility3.ts']).toBe(true);
    expect(ghostMap['utility5.ts']).toBe(true);
    expect(ghostMap['utility6.ts']).toBe(true);

    // Clean files → not haunted
    expect(ghostMap['utility1.ts']).toBe(false);
    expect(ghostMap['utility2.ts']).toBe(false);
    expect(ghostMap['utility4.ts']).toBe(false);
  });

  it('sets hasGhost: false for all files when no tests are failing', async () => {
    setupSourceFiles([
      'utility1.ts',
      'utility2.ts',
      'utility3.ts',
      'utility4.ts',
      'utility5.ts',
      'utility6.ts',
    ]);
    mockRunTests.mockResolvedValue([]); // no failing tests

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(200);
    for (const room of res.body as Array<{ filename: string; hasGhost: boolean }>) {
      expect(room.hasGhost).toBe(false);
    }
  });

  it('sets hasGhost: true for all files when every test file is failing', async () => {
    const allFiles = [
      'utility1.ts',
      'utility2.ts',
      'utility3.ts',
      'utility4.ts',
      'utility5.ts',
      'utility6.ts',
    ];
    setupSourceFiles(allFiles);
    mockRunTests.mockResolvedValue(
      allFiles.map((f) => f.replace('.ts', '.test.ts'))
    );

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(200);
    for (const room of res.body as Array<{ filename: string; hasGhost: boolean }>) {
      expect(room.hasGhost).toBe(true);
    }
  });

  it('sets hasGhost: true only for the single failing utility', async () => {
    setupSourceFiles([
      'utility1.ts',
      'utility2.ts',
      'utility3.ts',
      'utility4.ts',
      'utility5.ts',
      'utility6.ts',
    ]);
    mockRunTests.mockResolvedValue(['utility5.test.ts']);

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(200);

    const ghostMap: Record<string, boolean> = {};
    for (const room of res.body as Array<{ filename: string; hasGhost: boolean }>) {
      ghostMap[room.filename] = room.hasGhost;
    }

    expect(ghostMap['utility5.ts']).toBe(true);
    expect(ghostMap['utility1.ts']).toBe(false);
    expect(ghostMap['utility2.ts']).toBe(false);
    expect(ghostMap['utility3.ts']).toBe(false);
    expect(ghostMap['utility4.ts']).toBe(false);
    expect(ghostMap['utility6.ts']).toBe(false);
  });

  it('ignores failing test files that have no matching source file', async () => {
    // Only utility1.ts is in the source list; "orphan.test.ts" is in failing
    // but there is no "orphan.ts" source file — it must be ignored.
    setupSourceFiles(['utility1.ts', 'utility3.ts']);
    mockRunTests.mockResolvedValue(['utility3.test.ts', 'orphan.test.ts']);

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);

    const ghostMap: Record<string, boolean> = {};
    for (const room of res.body as Array<{ filename: string; hasGhost: boolean }>) {
      ghostMap[room.filename] = room.hasGhost;
    }

    expect(ghostMap['utility3.ts']).toBe(true);
    expect(ghostMap['utility1.ts']).toBe(false);
    // No entry for the phantom file
    expect(ghostMap['orphan.ts']).toBeUndefined();
  });

  it('returns all 6 rooms in the response for a full project', async () => {
    setupSourceFiles([
      'utility1.ts',
      'utility2.ts',
      'utility3.ts',
      'utility4.ts',
      'utility5.ts',
      'utility6.ts',
    ]);
    mockRunTests.mockResolvedValue([
      'utility3.test.ts',
      'utility5.test.ts',
      'utility6.test.ts',
    ]);

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(6);
  });

  it('each room object contains the required fields with correct types', async () => {
    setupSourceFiles(['utility3.ts']);
    mockRunTests.mockResolvedValue(['utility3.test.ts']);

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(200);
    const room = res.body[0] as Record<string, unknown>;
    expect(typeof room.filename).toBe('string');
    expect(typeof room.lineCount).toBe('number');
    expect(typeof room.complexityScore).toBe('number');
    expect(typeof room.hasGhost).toBe('boolean');
  });

  it('maps test filename by stripping .test.ts suffix from source filename', async () => {
    // Verifies the naming convention: "utility3.ts" → "utility3.test.ts"
    setupSourceFiles(['utility3.ts']);
    // Provide the matching test filename; hasGhost must be true
    mockRunTests.mockResolvedValue(['utility3.test.ts']);

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(200);
    expect(res.body[0].hasGhost).toBe(true);
  });

  it('does not set hasGhost when only the .ts suffix (not .test.ts) matches', async () => {
    // Guard: a failing entry of just "utility3.ts" (without .test.ts) should
    // NOT match, because we strip ".ts" and append ".test.ts"
    setupSourceFiles(['utility3.ts']);
    // Simulate the runTestsAndGetFailures returning an unexpected non-test-file name
    mockRunTests.mockResolvedValue(['utility3.ts']); // wrong format, not a test file name

    const res = await request(app).get('/rooms');

    expect(res.status).toBe(200);
    // "utility3.ts".replace('.ts', '.test.ts') === "utility3.test.ts"
    // "utility3.test.ts" is NOT in ['utility3.ts'], so hasGhost is false
    expect(res.body[0].hasGhost).toBe(false);
  });
});
