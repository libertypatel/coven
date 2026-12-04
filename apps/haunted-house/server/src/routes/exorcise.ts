import { Router, Request, Response, NextFunction } from 'express';
import path from 'path';
import { resolveSampleProjectDir } from '../lib/paths.js';
import { getAllSourceFiles } from './rooms.js';
import { sseManager } from '../lib/sse-manager.js';
import { performExorcism, ExorcismError, type PerformExorcismOptions } from '../lib/exorcism.js';
import { replayStorage } from '../lib/log-store.js';

/** Test seam: overrides for the exorcism workflow (sample dir, exec function). */
export const exorciseOverrides: { options?: PerformExorcismOptions } = {};

/** Filenames with an exorcism in progress. */
const inProgress = new Set<string>();

/**
 * Router for the /exorcise endpoints.
 */
const router = Router();

/** Absolute path of the sample project (same resolution as the rooms route). */
export function getSampleProjectDir(): string {
  return resolveSampleProjectDir();
}

/**
 * Returns true if `filename` is a plain `.ts` source file name that exists in
 * the sample project's `src/` directory.
 *
 * Rejects path separators, `..` segments, null bytes, dotfiles (e.g. temp
 * copies), and test files before consulting the list of known source files.
 */
export function isValidSourceFilename(filename: string, srcDir: string): boolean {
  if (typeof filename !== 'string' || filename.length === 0) return false;
  if (filename.includes('/') || filename.includes('\\') || filename.includes('\0')) return false;
  if (filename.includes('..') || filename.startsWith('.')) return false;
  if (!filename.endsWith('.ts') || filename.endsWith('.test.ts')) return false;
  return getAllSourceFiles(srcDir).includes(filename);
}

/**
 * Validates `:filename`; responds 404 when it is not a known source file.
 * On success, stores resolved values on `res.locals` for later handlers.
 */
export function validateFilename(req: Request, res: Response, next: NextFunction): void {
  const filename = String(req.params.filename ?? '');
  const srcDir = path.join(getSampleProjectDir(), 'src');

  if (!isValidSourceFilename(filename, srcDir)) {
    res.status(404).json({ error: 'File not found' });
    return;
  }

  res.locals.filename = filename;
  res.locals.srcDir = srcDir;
  next();
}

/**
 * POST /exorcise/:filename
 *
 * Runs the exorcism workflow (Coven creation, run, test, vote, apply), stores
 * the event log for replay and responds { status, hasGhost }.
 *
 * Error responses:
 *   HTTP 404 { error: "File not found" }  — unknown or invalid filename
 *   HTTP 500 { error: "Internal server error" } — unexpected failure
 *   HTTP 409 { error: "Exorcism already in progress" }
 */
router.post('/:filename', validateFilename, async (req: Request, res: Response) => {
  const filename = res.locals.filename as string;
  if (inProgress.has(filename)) {
    res.status(409).json({ error: 'Exorcism already in progress' });
    return;
  }
  inProgress.add(filename);
  try {
    const result = await performExorcism(filename, {
      sampleProjectDir: getSampleProjectDir(),
      ...exorciseOverrides.options,
      // Stream every Coven event to connected SSE clients as it happens.
      onEvent: (event) => {
        exorciseOverrides.options?.onEvent?.(event);
        sseManager.broadcast(filename, event);
      },
    });
    // Store the replay log first, then signal completion and close streams.
    replayStorage.storeLog(filename, result.events);
    sseManager.finish(filename, result.hasGhost);
    res.status(200).json({ status: result.status, hasGhost: result.hasGhost });
  } catch (error) {
    try {
      if (error instanceof ExorcismError && error.events.length > 0) {
        replayStorage.storeLog(filename, error.events);
      }
    } finally {
      // On failure the file is unchanged, so the ghost remains: hasGhost true.
      sseManager.finish(filename, true);
    }
    console.error('Error in POST /exorcise:', error);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    inProgress.delete(filename);
  }
});

/**
 * GET /exorcise/:filename/events
 *
 * Opens a Server-Sent Events stream for the file. The connection is
 * registered with the SSE manager (which unregisters it on close).
 * Events are broadcast by the exorcism workflow (task 6.3).
 */
router.get('/:filename/events', validateFilename, (req: Request, res: Response) => {
  const filename = res.locals.filename as string;

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  sseManager.add(filename, res);
  // Explicit cleanup on disconnect (idempotent with the manager's own handler).
  req.on('close', () => sseManager.remove(filename, res));
  // Request-side socket errors must not crash the process; the exorcism continues.
  req.on('error', (err) => {
    console.error(`SSE request error for ${filename}:`, err.message);
    sseManager.remove(filename, res);
  });
});

/**
 * GET /exorcise/:filename/log
 *
 * Returns the stored replay log as a JSON array of events.
 *   HTTP 404 { error: "File not found" } — unknown or invalid filename
 *   HTTP 404 { error: "No log found" }   — no stored log for the file
 */
router.get('/:filename/log', validateFilename, (_req: Request, res: Response) => {
  const log = replayStorage.getLog(res.locals.filename as string);
  if (!log) {
    res.status(404).json({ error: 'No log found' });
    return;
  }
  res.status(200).json(log);
});

export default router;
