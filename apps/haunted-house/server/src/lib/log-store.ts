import type { CovenEvent } from '@coven/coven';

/** In-memory replay log storage, keyed by filename. */
export class ReplayStorage {
  private logs = new Map<string, CovenEvent[]>();

  /** Store a log for a file, overwriting any previous log. Stores a copy. */
  storeLog(filename: string, events: CovenEvent[]): void {
    this.logs.set(filename, [...events]);
  }

  /** Return a copy of the stored log, or null if none exists. */
  getLog(filename: string): CovenEvent[] | null {
    const log = this.logs.get(filename);
    return log ? [...log] : null;
  }

  hasLog(filename: string): boolean {
    return this.logs.has(filename);
  }

  clear(): void {
    this.logs.clear();
  }
}

export const replayStorage = new ReplayStorage();
