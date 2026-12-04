import { describe, it, expect } from 'vitest';
import type { CovenEvent } from '@coven/coven';
import { ReplayStorage } from '../src/lib/log-store.js';

const ev = (n: number) => ({ type: 'error', message: `e${n}` }) as unknown as CovenEvent;

describe('ReplayStorage', () => {
  it('returns null for unknown filename', () => {
    const s = new ReplayStorage();
    expect(s.getLog('a.ts')).toBeNull();
    expect(s.hasLog('a.ts')).toBe(false);
  });

  it('stores and retrieves a log', () => {
    const s = new ReplayStorage();
    s.storeLog('a.ts', [ev(1), ev(2)]);
    expect(s.getLog('a.ts')).toEqual([ev(1), ev(2)]);
    expect(s.hasLog('a.ts')).toBe(true);
  });

  it('overwrites the previous log for the same filename', () => {
    const s = new ReplayStorage();
    s.storeLog('a.ts', [ev(1)]);
    s.storeLog('a.ts', [ev(2)]);
    expect(s.getLog('a.ts')).toEqual([ev(2)]);
  });

  it('keeps logs separate per filename', () => {
    const s = new ReplayStorage();
    s.storeLog('a.ts', [ev(1)]);
    s.storeLog('b.ts', [ev(2)]);
    expect(s.getLog('a.ts')).toEqual([ev(1)]);
    expect(s.getLog('b.ts')).toEqual([ev(2)]);
  });

  it('returns copies so callers cannot mutate stored data', () => {
    const s = new ReplayStorage();
    const input = [ev(1)];
    s.storeLog('a.ts', input);
    input.push(ev(2));
    s.getLog('a.ts')!.push(ev(3));
    expect(s.getLog('a.ts')).toEqual([ev(1)]);
  });

  it('clear removes all logs', () => {
    const s = new ReplayStorage();
    s.storeLog('a.ts', [ev(1)]);
    s.clear();
    expect(s.getLog('a.ts')).toBeNull();
  });
});
