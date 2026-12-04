import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useRooms } from './useRooms';

const sample = [
  { filename: 'utility1.ts', lineCount: 10, complexityScore: 2, hasGhost: false },
  { filename: 'utility3.ts', lineCount: 15, complexityScore: 5, hasGhost: true },
];

function mockFetch(impl: () => Promise<unknown>) {
  const fn = vi.fn(impl);
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useRooms', () => {
  it('fetches GET /rooms on mount and exposes rooms', async () => {
    const fetchFn = mockFetch(async () => ({ ok: true, json: async () => sample }));
    const { result } = renderHook(() => useRooms());

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(String((fetchFn.mock.calls as unknown[][])[0][0])).toMatch(/\/rooms$/);
    expect(result.current.rooms).toEqual(sample);
    expect(result.current.error).toBeNull();
  });

  it('sets error and no rooms on HTTP failure', async () => {
    mockFetch(async () => ({ ok: false, statusText: 'Internal Server Error' }));
    const { result } = renderHook(() => useRooms());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.rooms).toEqual([]);
  });

  it('sets error on network failure', async () => {
    mockFetch(async () => {
      throw new TypeError('Failed to fetch');
    });
    const { result } = renderHook(() => useRooms());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error?.message).toBe('Failed to fetch');
  });

  it('refetch reloads rooms and clears a previous error', async () => {
    let ok = false;
    const fetchFn = mockFetch(async () =>
      ok ? { ok: true, json: async () => sample } : { ok: false, statusText: 'err' }
    );
    const { result } = renderHook(() => useRooms());
    await waitFor(() => expect(result.current.error).not.toBeNull());

    ok = true;
    await act(async () => {
      await result.current.refetch();
    });

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(result.current.error).toBeNull();
    expect(result.current.rooms).toEqual(sample);
    expect(result.current.loading).toBe(false);
  });
});
