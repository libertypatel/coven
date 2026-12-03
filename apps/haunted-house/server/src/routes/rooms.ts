import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { calculateLineCount, calculateComplexityScore } from '../lib/file-analysis.js';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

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
 * Returns an array of Room objects with file analysis and test status
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const sampleProjectDir = path.resolve(
      process.cwd(),
      'apps/haunted-house/sample-project'
    );
    const srcDir = path.join(sampleProjectDir, 'src');

    // Get all TypeScript files in src/ excluding __tests__/
    const sourceFiles = getAllSourceFiles(srcDir);

    if (sourceFiles.length === 0) {
      return res.json([]);
    }

    // Run Vitest to get test results
    let failingTestFiles: string[] = [];
    try {
      failingTestFiles = await getFailingTestFiles(sampleProjectDir);
    } catch (error) {
      console.error('Error running Vitest:', error);
      return res.status(500).json({
        error: 'Failed to run tests',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }

    // Build Room objects
    const rooms: Room[] = sourceFiles.map((filename) => {
      const filePath = path.join(srcDir, filename);
      const content = fs.readFileSync(filePath, 'utf-8');

      // Check if this file has a failing test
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
    res.status(500).json({
      error: 'Failed to scan files',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * Get all TypeScript source files in a directory, excluding __tests__/
 */
function getAllSourceFiles(srcDir: string): string[] {
  if (!fs.existsSync(srcDir)) {
    return [];
  }

  const files = fs.readdirSync(srcDir);
  return files
    .filter((file) => {
      // Include only .ts files, exclude __tests__ directory and test files
      if (!file.endsWith('.ts')) return false;
      if (file.endsWith('.test.ts')) return false;
      return true;
    })
    .sort();
}

/**
 * Run Vitest and extract failing test file names
 */
async function getFailingTestFiles(sampleProjectDir: string): Promise<string[]> {
  try {
    // Run Vitest with JSON reporter in the sample-project directory
    const { stdout, stderr } = await execAsync(
      'npm test -- --reporter=json',
      {
        cwd: sampleProjectDir,
        maxBuffer: 10 * 1024 * 1024, // 10MB buffer for large test output
      }
    );

    // Parse the JSON output
    let testResults;
    try {
      testResults = JSON.parse(stdout);
    } catch (parseError) {
      console.error('Failed to parse Vitest JSON output:', stdout);
      throw new Error('Failed to parse test output');
    }

    // Extract failing test files from the results
    const failingFiles = extractFailingTestFiles(testResults);
    return failingFiles;
  } catch (error) {
    // Vitest exits with non-zero code if tests fail, which throws in exec
    // We need to handle this case and try to parse the output anyway
    if (error instanceof Error && 'stderr' in error && 'stdout' in error) {
      const errorWithOutput = error as any;
      try {
        const testResults = JSON.parse(errorWithOutput.stdout);
        const failingFiles = extractFailingTestFiles(testResults);
        return failingFiles;
      } catch (parseError) {
        console.error('Failed to parse Vitest JSON output:', errorWithOutput.stdout);
        throw new Error('Failed to parse test output');
      }
    }

    // If we can't extract any output, it's a runner failure
    throw new Error('Test runner failure');
  }
}

/**
 * Extract failing test file names from Vitest JSON output
 */
function extractFailingTestFiles(testResults: any): string[] {
  const failingFiles: Set<string> = new Set();

  // Handle Vitest JSON format with 'testResults' array
  if (testResults.testResults && Array.isArray(testResults.testResults)) {
    for (const result of testResults.testResults) {
      // Check if this test file has failures
      if (result.assertionResults && Array.isArray(result.assertionResults)) {
        const hasFailures = result.assertionResults.some(
          (assertion: any) => assertion.status === 'failed'
        );
        if (hasFailures && result.name) {
          // Extract just the filename from the full path
          const filename = path.basename(result.name);
          failingFiles.add(filename);
        }
      }
    }
  }

  return Array.from(failingFiles).sort();
}

export default router;
