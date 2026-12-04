import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const REL_SAMPLE_PROJECT = 'apps/haunted-house/sample-project';

/**
 * Absolute path of the Sample Project, independent of the working directory.
 *
 * Resolution order:
 *   1. `<process.cwd()>/apps/haunted-house/sample-project` if it exists
 *      (repo-root cwd; also the seam tests use by mocking `process.cwd`).
 *   2. `../../../sample-project` relative to this module (server/src/lib),
 *      which is correct for any cwd, e.g. `npm start` in `server/`.
 */
export function resolveSampleProjectDir(): string {
  const fromCwd = path.resolve(process.cwd(), REL_SAMPLE_PROJECT);
  try {
    if (fs.statSync(fromCwd).isDirectory()) return fromCwd;
  } catch {
    // not found from cwd; fall through to the module-relative path
  }
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, '../../../sample-project');
}
