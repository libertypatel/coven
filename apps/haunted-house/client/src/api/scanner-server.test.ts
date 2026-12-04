// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { subscribeToExorcismEvents } from './scanner-server';

class FakeEventSource {
  static last: FakeEventSource;
  listeners: Record<string, (e: any) => void> = {};
  closed = false;
  constructor(public url: string) { FakeEventSource.last = this; }
  addEventListener(t: string, cb: (e: any) => void) { this.listeners[t] = cb; }
  close() { this.closed = true; }
}

describe('subscribeToExorcismEvents', () => {
  beforeEach(() => { vi.stubGlobal('EventSource', FakeEventSource); });

  it('parses message events, signals open, and closes on done', () => {
    const onEvent = vi.fn(), onError = vi.fn(), onComplete = vi.fn(), onOpen = vi.fn();
    subscribeToExorcismEvents('a.ts', onEvent, onError, onComplete, onOpen);
    const es = FakeEventSource.last;
    expect(es.url).toContain('/exorcise/a.ts/events');
    es.listeners.open({});
    expect(onOpen).toHaveBeenCalled();
    const ev = { type: 'vote-cast', timestamp: 't', payload: { a: 1 } };
    es.listeners.message({ data: JSON.stringify(ev) });
    expect(onEvent).toHaveBeenCalledWith(ev);
    es.listeners.done({ data: JSON.stringify({ hasGhost: false }) });
    expect(onEvent).toHaveBeenLastCalledWith({ type: 'done', data: { hasGhost: false } });
    expect(onComplete).toHaveBeenCalled();
    expect(es.closed).toBe(true);
  });

  it('reports malformed events via onError', () => {
    const onError = vi.fn();
    subscribeToExorcismEvents('a.ts', vi.fn(), onError, vi.fn());
    FakeEventSource.last.listeners.message({ data: '{bad' });
    expect(onError).toHaveBeenCalled();
  });
});
