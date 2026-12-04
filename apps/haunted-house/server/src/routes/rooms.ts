import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { resolveSampleProjectDir } from '../lib/paths.js';
import { calculateLineCount, calculateComplexityScore } from '../lib/file-analysis.js';
import { runTestsAndGetFailures } from '../lib/vitest-runner.js';

/**
 * Room interface representing a source file with its metrics
 */
export interface Room {
  filename: string;
  lineCount: number;
  complexityScore: number;
  hasGhost: boolean;
}

/**
 * Router for the /rooms endpoint
 */
const router = Router();

/**
 * GET /rooms
 * Returns an array of Room objects with file analysis and test status.
 *
 * Error responses:
 *   HTTP 500 { error: "Failed to scan files" }         — file system failure
 *   HTTP 500 { error: "Failed to run tests" }          — test runner OS/spawn error
 *   HTTP 500 { error: "Failed to parse test output" }  — Vitest JSON parse error
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const sampleProjectDir = resolveSampleProjectDir();
    const srcDir = path.join(sampleProjectDir, 'src');

    // Get all TypeScript files in src/ excluding __tests__/
    const sourceFiles = getAllSourceFiles(srcDir);

    if (sourceFiles.length === 0) {
      return res.json([]);
    }

    // Run Vitest to get test results
    // runTestsAndGetFailures throws with descriptive messages on failure:
    //   "Failed to parse test output" — Vitest stdout is not parseable JSON
    //   "Test runner failure"         — exec could not spawn or produced no output
    let failingTestFiles: string[] = [];
    try {
      failingTestFiles = await runTestsAndGetFailures(sampleProjectDir);
    } catch (error) {
      console.error('Error running Vitest:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      if (message === 'Failed to parse test output') {
        return res.status(500).json({ error: 'Failed to parse test output' });
      }
      return res.status(500).json({ error: 'Failed to run tests' });
    }

    // Build Room objects
    const rooms: Room[] = sourceFiles.map((filename) => {
      const filePath = path.join(srcDir, filename);
      const content = fs.readFileSync(filePath, 'utf-8');

      // A file is haunted when its test file reports at least one failing test
      const testFilename = filename.replace('.ts', '.test.ts');
      const hasGhost = failingTestFiles.includes(testFilename);

      return {
        filename,
        lineCount: calculateLineCount(content),
        complexityScore: calculateComplexityScore(content),
        hasGhost,
      };
    });

    res.json(rooms);
  } catch (error) {
    console.error('Error in GET /rooms:', error);
    // Details stay in the server log only (no paths/system info in the response).
    res.status(500).json({ error: 'Failed to scan files' });
  }
});

/**
 * Get all TypeScript source files in a directory, excluding __tests__/.
 * Returns an empty array if the directory does not exist.
 */
export function getAllSourceFiles(srcDir: string): string[] {
  if (!fs.existsSync(srcDir)) {
    return [];
  }

  const files = fs.readdirSync(srcDir);
  return files
    .filter((file) => {
      if (!file.endsWith('.ts')) return false;
      if (file.endsWith('.test.ts')) return false;
      return true;
    })
    .sort();
}

export default router;
