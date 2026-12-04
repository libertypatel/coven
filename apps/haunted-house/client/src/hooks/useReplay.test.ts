import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

vi.mock('../api/scanner-server', () => ({ fetchReplayLog: vi.fn() }));
import { fetchReplayLog } from '../api/scanner-server';
import { useReplay, REPLAY_ERROR_MESSAGE } from './useReplay';

const ev = (n: number) => ({ type: 'agent-thinking', timestamp: 't', payload: { agentId: `a${n}` } }) as any;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('useReplay', () => {
  it('does nothing for a null filename', () => {
    const { result } = renderHook(() => useReplay(null));
    expect(fetchReplayLog).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ events: [], currentIndex: -1, error: null, isLoading: false });
  });

  it('fetches the log, shows loading, then starts at index 0', async () => {
    vi.mocked(fetchReplayLog).mockResolvedValue([ev(1), ev(2)]);
    const { result } = renderHook(() => useReplay('utility3.ts'));
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(fetchReplayLog).toHaveBeenCalledWith('utility3.ts');
    expect(result.current.events).toHaveLength(2);
    expect(result.current.currentIndex).toBe(0);
    act(() => result.current.next());
    act(() => result.current.next());
    expect(result.current.currentIndex).toBe(1);
  });

  it('sets a generic error and logs details on failure', async () => {
    vi.mocked(fetchReplayLog).mockRejectedValue(new Error('HTTP 404 /secret'));
    const { result } = renderHook(() => useReplay('utility3.ts'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBe(REPLAY_ERROR_MESSAGE);
    expect(result.current.events).toEqual([]);
    expect(result.current.currentIndex).toBe(-1);
    expect(console.error).toHaveBeenCalled();
  });

  it('ignores a stale response after the filename changes', async () => {
    let resolveA: (v: any) => void = () => {};
    vi.mocked(fetchReplayLog).mockImplementation((f: string) =>
      f === 'a.ts' ? new Promise((r) => { resolveA = r; }) : Promise.resolve([ev(9)])
    );
    const { result, rerender } = renderHook(({ f }) => useReplay(f), { initialProps: { f: 'a.ts' as string | null } });
    rerender({ f: 'b.ts' });
    await waitFor(() => expect(result.current.events).toHaveLength(1));
    await act(async () => resolveA([ev(1), ev(2), ev(3)]));
    expect(result.current.events).toHaveLength(1);
  });

  it('ignores a response that arrives after replay is closed', async () => {
    let resolveA: (v: any) => void = () => {};
    vi.mocked(fetchReplayLog).mockImplementation(() => new Promise((r) => { resolveA = r; }));
    const { result, rerender } = renderHook(({ f }) => useReplay(f), { initialProps: { f: 'a.ts' as string | null } });
    rerender({ f: null });
    await act(async () => resolveA([ev(1)]));
    expect(result.current.events).toEqual([]);
    expect(result.current.isLoading).toBe(false);
  });
});
