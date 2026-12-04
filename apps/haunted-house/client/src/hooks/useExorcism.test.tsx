// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { renderHook, act, cleanup, waitFor } from '@testing-library/react';

vi.mock('../api/scanner-server', () => ({
  triggerExorcism: vi.fn(),
  subscribeToExorcismEvents: vi.fn(),
}));

import { triggerExorcism, subscribeToExorcismEvents } from '../api/scanner-server';
import { useExorcism } from './useExorcism';

afterEach(cleanup);

describe('useExorcism', () => {
  let resolvePost: (v: { status: 'approved'; hasGhost: boolean }) => void;
  let rejectPost: (e: Error) => void;
  const unsubscribe = vi.fn();
  let emit: (e: unknown) => void;
  let openStream: () => void;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(triggerExorcism).mockImplementation(
      () => new Promise((res, rej) => { resolvePost = res; rejectPost = rej; })
    );
    vi.mocked(subscribeToExorcismEvents).mockImplementation((_f, onEv, _onErr, _onComplete, onOpen) => {
      emit = (e) => onEv(e as any);
      openStream = () => onOpen?.();
      return unsubscribe;
    });
  });

  it('subscribes first, POSTs only after the stream opens, ignores double start', () => {
    const { result } = renderHook(() => useExorcism());
    act(() => {
      result.current.startExorcism('utility3.ts');
      result.current.startExorcism('utility3.ts');
    });
    expect(subscribeToExorcismEvents).toHaveBeenCalledTimes(1);
    expect(triggerExorcism).not.toHaveBeenCalled();
    expect(result.current.exorcising.has('utility3.ts')).toBe(true);
    act(() => openStream());
    act(() => openStream()); // duplicate open must not POST twice
    expect(triggerExorcism).toHaveBeenCalledTimes(1);
    expect(triggerExorcism).toHaveBeenCalledWith('utility3.ts');
  });

  it('POSTs after the open timeout if the stream never opens', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useExorcism());
    act(() => result.current.startExorcism('utility3.ts'));
    act(() => { vi.advanceTimersByTime(3500); });
    vi.useRealTimers();
    expect(triggerExorcism).toHaveBeenCalledTimes(1);
  });

  it('forwards parsed stream events to onEvent', () => {
    const onEvent = vi.fn();
    const { result } = renderHook(() => useExorcism({ onEvent }));
    act(() => result.current.startExorcism('utility3.ts'));
    const ev = { type: 'agent-thinking', timestamp: 't', payload: {} };
    act(() => emit(ev));
    expect(onEvent).toHaveBeenCalledWith('utility3.ts', ev);
  });

  it('keeps the stream open after POST resolves and closes it on unmount', async () => {
    const { result, unmount } = renderHook(() => useExorcism());
    act(() => result.current.startExorcism('utility3.ts'));
    act(() => openStream());
    await act(async () => resolvePost({ status: 'approved', hasGhost: false }));
    expect(unsubscribe).not.toHaveBeenCalled();
    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('clears in-progress state and calls onComplete when POST resolves', async () => {
    const onComplete = vi.fn();
    const { result } = renderHook(() => useExorcism({ onComplete }));
    act(() => result.current.startExorcism('utility3.ts'));
    act(() => openStream());
    await act(async () => resolvePost({ status: 'approved', hasGhost: false }));
    expect(result.current.exorcising.size).toBe(0);
    expect(onComplete).toHaveBeenCalledWith('utility3.ts', { status: 'approved', hasGhost: false });
  });

  it('clears in-progress state, closes stream and calls onError when POST fails', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onError = vi.fn();
    const { result } = renderHook(() => useExorcism({ onError }));
    act(() => result.current.startExorcism('utility3.ts'));
    act(() => openStream());
    await act(async () => rejectPost(new Error('boom')));
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
    await waitFor(() => expect(result.current.exorcising.size).toBe(0));
    expect(onError).toHaveBeenCalledWith('utility3.ts', expect.any(Error));
  });
});

describe('useExorcism stream errors (9.5)', () => {
  let fail: (e: Error) => void;
  let emit: (e: unknown) => void;
  let resolvePost: (v: { status: 'approved'; hasGhost: boolean }) => void;
  const unsubscribe = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(triggerExorcism).mockImplementation(() => new Promise((res) => { resolvePost = res; }));
    vi.mocked(subscribeToExorcismEvents).mockImplementation((_f, onEv, onErr) => {
      emit = (e) => onEv(e as any);
      fail = onErr;
      return unsubscribe;
    });
  });

  it('reports a stream error once, closes the stream, logs details, and still POSTs', () => {
    const onStreamError = vi.fn();
    const { result } = renderHook(() => useExorcism({ onStreamError }));
    act(() => result.current.startExorcism('utility3.ts'));
    act(() => fail(new Error('SSE connection error')));
    act(() => fail(new Error('SSE connection error')));
    expect(onStreamError).toHaveBeenCalledTimes(1);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalled();
    expect(triggerExorcism).toHaveBeenCalledTimes(1);
  });

  it('error event followed by done still clears in-progress state', () => {
    const onEvent = vi.fn();
    const { result } = renderHook(() => useExorcism({ onEvent }));
    act(() => result.current.startExorcism('utility3.ts'));
    act(() => emit({ type: 'error', timestamp: 't', payload: { message: 'vitest failed' } }));
    expect(result.current.exorcising.size).toBe(1);
    act(() => emit({ type: 'done', data: { hasGhost: true } }));
    expect(result.current.exorcising.size).toBe(0);
    expect(onEvent).toHaveBeenCalledTimes(2);
  });

  it('allows a new exorcism after a failed POST', async () => {
    vi.mocked(triggerExorcism).mockRejectedValueOnce(new Error('500 internal'));
    const { result } = renderHook(() => useExorcism());
    act(() => result.current.startExorcism('utility3.ts'));
    await act(async () => { fail(new Error('x')); });
    await waitFor(() => expect(result.current.exorcising.size).toBe(0));
    act(() => result.current.startExorcism('utility3.ts'));
    expect(result.current.exorcising.has('utility3.ts')).toBe(true);
  });
});
