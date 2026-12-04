/**
 * SSE connection management: a per-filename registry of client responses.
 */

/** Minimal subset of an Express/Node response used for SSE. */
export interface SseResponse {
  write(chunk: string): unknown;
  end(): unknown;
  on?(event: 'close' | 'error', listener: (err?: Error) => void): unknown;
  writableEnded?: boolean;
  destroyed?: boolean;
}

/** Formats an SSE message. Default event name is `message`. */
export function formatSseMessage(data: unknown, event = 'message'): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export class SseManager {
  private clients = new Map<string, Set<SseResponse>>();

  /** Registers a client; it is removed automatically when it closes. */
  add(filename: string, res: SseResponse): void {
    let set = this.clients.get(filename);
    if (!set) {
      set = new Set();
      this.clients.set(filename, set);
    }
    set.add(res);
    res.on?.('close', () => this.remove(filename, res));
    // A socket error (e.g. ECONNRESET) emitted without a listener would crash
    // the process. Log it, drop the client and end the response.
    res.on?.('error', (err) => {
      console.error(`SSE connection error for ${filename}:`, err?.message ?? err);
      this.remove(filename, res);
      try {
        if (!res.writableEnded) res.end();
      } catch {
        // already broken
      }
    });
  }

  /** Removes one client, or all clients' registrations if `res` is omitted. */
  remove(filename: string, res?: SseResponse): void {
    const set = this.clients.get(filename);
    if (!set) return;
    if (res) set.delete(res);
    else set.clear();
    if (set.size === 0) this.clients.delete(filename);
  }

  count(filename: string): number {
    return this.clients.get(filename)?.size ?? 0;
  }

  /** Sends an event as `event: message` to all clients of a file. */
  broadcast(filename: string, event: unknown): void {
    this.send(filename, formatSseMessage(event, 'message'));
  }

  /** Sends the named `done` event with the final hasGhost value. */
  sendDone(filename: string, hasGhost: boolean): void {
    this.send(filename, formatSseMessage({ hasGhost }, 'done'));
  }

  /** Ends and unregisters all clients of a file. */
  close(filename: string): void {
    const set = this.clients.get(filename);
    if (!set) return;
    this.clients.delete(filename);
    for (const res of set) {
      try {
        if (!res.writableEnded) res.end();
      } catch {
        // ignore errors from already-broken connections
      }
    }
  }

  /** Sends `done` then closes all clients of a file. */
  finish(filename: string, hasGhost: boolean): void {
    this.sendDone(filename, hasGhost);
    this.close(filename);
  }

  private send(filename: string, payload: string): void {
    const set = this.clients.get(filename);
    if (!set) return;
    for (const res of [...set]) {
      if (res.writableEnded || res.destroyed) {
        set.delete(res);
        continue;
      }
      try {
        res.write(payload);
      } catch {
        set.delete(res); // drop failing client; others keep receiving
      }
    }
    if (set.size === 0) this.clients.delete(filename);
  }
}

export const sseManager = new SseManager();
