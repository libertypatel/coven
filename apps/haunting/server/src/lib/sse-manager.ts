/** SSE client registry for the single game session. */

export interface SseResponse {
  write(chunk: string): unknown;
  end(): unknown;
  on?(event: 'close' | 'error', listener: (err?: Error) => void): unknown;
  writableEnded?: boolean;
  destroyed?: boolean;
}

export function formatSseMessage(data: unknown, event = 'message'): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export class SseManager {
  private clients = new Set<SseResponse>();

  add(res: SseResponse): void {
    this.clients.add(res);
    res.on?.('close', () => this.clients.delete(res));
    res.on?.('error', () => {
      this.clients.delete(res);
      try {
        if (!res.writableEnded) res.end();
      } catch {
        // already broken
      }
    });
  }

  count(): number {
    return this.clients.size;
  }

  broadcast(event: unknown): void {
    const payload = formatSseMessage(event);
    for (const res of [...this.clients]) {
      if (res.writableEnded || res.destroyed) {
        this.clients.delete(res);
        continue;
      }
      try {
        res.write(payload);
      } catch {
        this.clients.delete(res);
      }
    }
  }
}

export const sseManager = new SseManager();
