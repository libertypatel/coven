import { describe, it, expect } from 'vitest';
import { SseManager, formatSseMessage } from '../src/lib/sse-manager';

function fakeRes() {
  const writes: string[] = [];
  let closeCb: (() => void) | undefined;
  return {
    writes,
    ended: false,
    writableEnded: false,
    write(c: string) { writes.push(c); },
    end() { this.ended = true; this.writableEnded = true; },
    on(_e: 'close', cb: () => void) { closeCb = cb; },
    triggerClose() { closeCb?.(); },
  };
}

describe('SseManager', () => {
  it('formats messages', () => {
    expect(formatSseMessage({ a: 1 })).toBe('event: message\ndata: {"a":1}\n\n');
    expect(formatSseMessage({ hasGhost: false }, 'done')).toBe('event: done\ndata: {"hasGhost":false}\n\n');
  });

  it('broadcasts only to clients of the same file', () => {
    const m = new SseManager();
    const a = fakeRes(), b = fakeRes(), c = fakeRes();
    m.add('f1', a); m.add('f1', b); m.add('f2', c);
    m.broadcast('f1', { type: 'agent-message' });
    expect(a.writes).toEqual(['event: message\ndata: {"type":"agent-message"}\n\n']);
    expect(b.writes).toHaveLength(1);
    expect(c.writes).toHaveLength(0);
  });

  it('removes a client on close and stops sending to it', () => {
    const m = new SseManager();
    const a = fakeRes();
    m.add('f', a);
    a.triggerClose();
    expect(m.count('f')).toBe(0);
    m.broadcast('f', {});
    expect(a.writes).toHaveLength(0);
  });

  it('finish sends done, ends all clients and clears registry', () => {
    const m = new SseManager();
    const a = fakeRes(), b = fakeRes();
    m.add('f', a); m.add('f', b);
    m.finish('f', true);
    expect(a.writes).toEqual(['event: done\ndata: {"hasGhost":true}\n\n']);
    expect(a.ended && b.ended).toBe(true);
    expect(m.count('f')).toBe(0);
  });

  it('a failing client does not block others', () => {
    const m = new SseManager();
    const bad = fakeRes();
    bad.write = () => { throw new Error('broken'); };
    const good = fakeRes();
    m.add('f', bad); m.add('f', good);
    m.broadcast('f', { x: 1 });
    expect(good.writes).toHaveLength(1);
    expect(m.count('f')).toBe(1);
  });

  it('operations on unknown filenames are no-ops', () => {
    const m = new SseManager();
    expect(() => { m.broadcast('x', {}); m.close('x'); m.remove('x'); }).not.toThrow();
  });
});

describe('SseManager error handling (6.5)', () => {
  function errRes() {
    const handlers: Record<string, (e?: Error) => void> = {};
    return {
      ended: false,
      writableEnded: false,
      destroyed: false,
      writes: [] as string[],
      write(c: string) { this.writes.push(c); },
      end() { this.ended = true; this.writableEnded = true; },
      on(e: string, cb: (err?: Error) => void) { handlers[e] = cb; },
      emit(e: string, err?: Error) { handlers[e]?.(err); },
    };
  }
  it('registers an error listener that removes and ends the client without throwing', () => {
    const m = new SseManager();
    const a = errRes(), b = errRes();
    m.add('f', a); m.add('f', b);
    expect(() => a.emit('error', new Error('read ECONNRESET'))).not.toThrow();
    expect(m.count('f')).toBe(1);
    expect(a.ended).toBe(true);
    m.broadcast('f', { x: 1 });
    expect(b.writes).toHaveLength(1);
    expect(a.writes).toHaveLength(0);
  });
  it('skips and drops destroyed or ended clients on broadcast', () => {
    const m = new SseManager();
    const a = errRes();
    m.add('f', a);
    a.destroyed = true;
    m.broadcast('f', {});
    expect(a.writes).toHaveLength(0);
    expect(m.count('f')).toBe(0);
  });
  it('drops a client whose write throws and still finishes others', () => {
    const m = new SseManager();
    const bad = errRes(), good = errRes();
    bad.write = () => { throw new Error('EPIPE'); };
    m.add('f', bad); m.add('f', good);
    expect(() => m.finish('f', true)).not.toThrow();
    expect(good.writes[0]).toContain('event: done');
    expect(good.ended).toBe(true);
    expect(m.count('f')).toBe(0);
  });
});
