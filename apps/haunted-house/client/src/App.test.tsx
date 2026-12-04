// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, act, cleanup, waitFor } from '@testing-library/react';

vi.mock('./api/scanner-server', () => ({
  fetchRooms: vi.fn(),
  triggerExorcism: vi.fn(),
  subscribeToExorcismEvents: vi.fn(),
  fetchReplayLog: vi.fn(() => Promise.reject(new Error('Not Found'))),
}));
import { fetchRooms, triggerExorcism, subscribeToExorcismEvents, fetchReplayLog } from './api/scanner-server';
import App from './App';

afterEach(cleanup);

const ghostRoom = { filename: 'utility3.ts', lineCount: 50, complexityScore: 5, hasGhost: true };
const cleanRoom = { ...ghostRoom, hasGhost: false };

describe('App done signal handling', () => {
  let emit: (e: unknown) => void;
  let openStream: () => void;
  let resolvePost: (v: { status: 'approved' | 'rejected'; hasGhost: boolean }) => void;

  beforeEach(() => {
    vi.clearAllMocks();
    // Server still reports the ghost until the reconcile refetch (slow/stale) to prove optimism.
    vi.mocked(fetchRooms).mockResolvedValueOnce([ghostRoom]);
    vi.mocked(triggerExorcism).mockImplementation(() => new Promise((res) => { resolvePost = res; }));
    vi.mocked(subscribeToExorcismEvents).mockImplementation((_f, onEv, _e, _c, onOpen) => {
      emit = (e) => onEv(e as any);
      openStream = () => onOpen?.();
      return vi.fn();
    });
  });

  const start = async () => {
    render(<App />);
    const ghost = await screen.findByText('👻');
    act(() => ghost.click());
    act(() => openStream());
  };

  it('removes the ghost immediately on done, before the POST resolves or refetch completes', async () => {
    await start();
    vi.mocked(fetchRooms).mockReturnValue(new Promise(() => {})); // refetch never completes
    act(() => emit({ type: 'done', data: { hasGhost: false } }));
    await waitFor(() => expect(screen.queryByText('👻')).toBeNull());
    expect(screen.getAllByText(/Exorcism complete/).length).toBeGreaterThan(0); // Séance Log keeps done entry
  });

  it('gives the same end state when the POST resolves before the done event', async () => {
    await start();
    vi.mocked(fetchRooms).mockResolvedValue([cleanRoom]);
    await act(async () => resolvePost({ status: 'approved', hasGhost: false }));
    act(() => emit({ type: 'done', data: { hasGhost: false } }));
    await waitFor(() => expect(screen.queryByText('👻')).toBeNull());
    expect(fetchRooms).toHaveBeenCalledTimes(3);
  });

  it('keeps the ghost when done reports hasGhost true (rejected)', async () => {
    await start();
    vi.mocked(fetchRooms).mockResolvedValue([ghostRoom]);
    act(() => emit({ type: 'done', data: { hasGhost: true } }));
    await act(async () => resolvePost({ status: 'rejected', hasGhost: true }));
    await waitFor(() => expect(fetchRooms).toHaveBeenCalledTimes(3));
    expect(screen.getByText('👻')).toBeTruthy();
  });
});

describe('App exorcism error handling (9.5)', () => {
  let emit: (e: unknown) => void;
  let fail: (e: Error) => void;
  let openStream: () => void;
  let rejectPost: (e: Error) => void;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(fetchRooms).mockResolvedValue([ghostRoom]);
    vi.mocked(triggerExorcism).mockImplementation(() => new Promise((_res, rej) => { rejectPost = rej; }));
    vi.mocked(subscribeToExorcismEvents).mockImplementation((_f, onEv, onErr, _c, onOpen) => {
      emit = (e) => onEv(e as any);
      fail = onErr;
      openStream = () => onOpen?.();
      return vi.fn();
    });
  });

  const start = async () => {
    render(<App />);
    const ghost = await screen.findByText('👻');
    act(() => ghost.click());
  };

  it('shows a generic error, hides server details, keeps the ghost and re-enables the button on POST failure', async () => {
    await start();
    act(() => openStream());
    await act(async () => rejectPost(new Error('Failed to trigger exorcism: ENOENT /secret/path')));
    expect(await screen.findByText(/The exorcism failed\. Please try again\./)).toBeTruthy();
    expect(screen.queryByText(/ENOENT/)).toBeNull();
    expect(console.error).toHaveBeenCalled();
    expect(screen.getByText('👻')).toBeTruthy();
    vi.mocked(subscribeToExorcismEvents).mockClear();
    act(() => screen.getByText('👻').click());
    expect(subscribeToExorcismEvents).toHaveBeenCalledTimes(1);
  });

  it('shows one connection error entry when the stream fails repeatedly', async () => {
    await start();
    act(() => fail(new Error('SSE connection error: http://internal')));
    act(() => fail(new Error('SSE connection error: http://internal')));
    expect(screen.getAllByText(/Lost connection to the séance/)).toHaveLength(1);
    expect(screen.queryByText(/internal/)).toBeNull();
  });

  it('renders server-sent error events and resolves on the following done', async () => {
    await start();
    act(() => openStream());
    act(() => emit({ type: 'error', timestamp: 't', payload: { message: 'Tests could not run' } }));
    expect(screen.getByText(/Error: Tests could not run/)).toBeTruthy();
    act(() => emit({ type: 'done', data: { hasGhost: true } }));
    expect(screen.getByText(/Exorcism complete/)).toBeTruthy();
    await waitFor(() => expect((screen.getByText('👻').closest('button') as HTMLButtonElement | null)?.disabled ?? false).toBe(false));
  });
});

describe('App replay fetching and display (10.2)', () => {
  const log = [
    { type: 'agent-thinking', timestamp: 't', payload: { agentId: 'alpha' } },
    { type: 'agent-thinking', timestamp: 't', payload: { agentId: 'beta' } },
  ];
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(fetchRooms).mockResolvedValue([cleanRoom]);
  });
  const clickReplay = async () => {
    render(<App />);
    const btn = await screen.findByRole('button', { name: /Replay exorcism for utility3\.ts/ });
    act(() => btn.click());
  };

  it('shows loading, then only the first event; Next reveals the second', async () => {
    vi.mocked(fetchReplayLog).mockResolvedValue(log as any);
    await clickReplay();
    expect(await screen.findByText(/Agent alpha is thinking/)).toBeTruthy();
    expect(screen.queryByText(/Agent beta is thinking/)).toBeNull();
    act(() => screen.getByRole('button', { name: 'Next' }).click());
    expect(screen.getByText(/Agent beta is thinking/)).toBeTruthy();
  });

  it('shows a generic error and no replay controls when the fetch fails', async () => {
    // First call is the availability probe (succeeds so the button shows); the replay fetch fails.
    vi.mocked(fetchReplayLog)
      .mockResolvedValueOnce(log as any)
      .mockRejectedValue(new Error('boom /secret'));
    await clickReplay();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText(/secret/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  });
});

describe('App replay button availability (10.1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchRooms).mockResolvedValue([cleanRoom, { ...cleanRoom, filename: 'utility1.ts' }]);
    vi.mocked(fetchReplayLog).mockImplementation((f: string) =>
      f === 'utility3.ts' ? Promise.resolve([]) : Promise.reject(new Error('Not Found'))
    );
  });

  it('shows Replay after load only for rooms with a stored server log', async () => {
    render(<App />);
    expect(await screen.findByRole('button', { name: /Replay exorcism for utility3\.ts/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Replay exorcism for utility1\.ts/ })).toBeNull();
  });
});

describe('App replay integration (10.4)', () => {
  const ev = (id: string) => ({ type: 'agent-thinking', timestamp: 't', payload: { agentId: id } });
  let openStream: () => void;
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(fetchRooms).mockResolvedValue([ghostRoom]);
    vi.mocked(triggerExorcism).mockImplementation(() => new Promise(() => {}));
    vi.mocked(subscribeToExorcismEvents).mockImplementation((_f, _onEv, _e, _c, onOpen) => {
      openStream = () => onOpen?.();
      return vi.fn();
    });
  });
  const replayBtn = () => screen.findByRole('button', { name: /Replay exorcism for utility3\.ts/ });

  it('reveals one event per Next, completes, focuses Next, and refocuses Replay on close', async () => {
    vi.mocked(fetchReplayLog).mockResolvedValue([ev('a1'), ev('b2'), ev('c3')] as any);
    render(<App />);
    const btn = await replayBtn();
    act(() => btn.click());
    expect(await screen.findByText(/Agent a1 is thinking/)).toBeTruthy();
    const next = screen.getByRole('button', { name: 'Next' });
    expect(document.activeElement).toBe(next);
    expect(screen.queryByText(/Agent b2 is thinking/)).toBeNull();
    act(() => next.click());
    expect(screen.getByText(/Agent b2 is thinking/)).toBeTruthy();
    expect(screen.queryByText(/Agent c3 is thinking/)).toBeNull();
    act(() => screen.getByRole('button', { name: 'Next' }).click());
    expect(screen.getByText(/Agent c3 is thinking/)).toBeTruthy();
    expect(screen.getByText('Replay complete')).toBeTruthy();
    act(() => screen.getByRole('button', { name: 'Close Séance Log' }).click());
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    expect(document.activeElement).toBe(await replayBtn());
  });

  it('refetches on every Replay click so a new log replaces a stale one', async () => {
    vi.mocked(fetchReplayLog).mockResolvedValue([ev('old1')] as any);
    render(<App />);
    const first = await replayBtn();
    act(() => first.click());
    expect(await screen.findByText(/Agent old1 is thinking/)).toBeTruthy();
    act(() => screen.getByRole('button', { name: 'Close Séance Log' }).click());
    vi.mocked(fetchReplayLog).mockResolvedValue([ev('new1')] as any);
    act(() => (screen.getByRole('button', { name: /Replay exorcism for utility3\.ts/ }) as HTMLButtonElement).click());
    expect(await screen.findByText(/Agent new1 is thinking/)).toBeTruthy();
    expect(screen.queryByText(/Agent old1 is thinking/)).toBeNull();
  });

  it('starting an exorcism ends the replay and disables Replay for that room', async () => {
    vi.mocked(fetchReplayLog).mockResolvedValue([ev('a1'), ev('b2')] as any);
    render(<App />);
    const rb = await replayBtn();
    act(() => rb.click());
    expect(await screen.findByRole('button', { name: 'Next' })).toBeTruthy();
    act(() => screen.getByText('👻').click());
    act(() => openStream());
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    expect(screen.queryByText(/Agent a1 is thinking/)).toBeNull();
    expect((screen.getByRole('button', { name: /Replay exorcism for utility3\.ts/ }) as HTMLButtonElement).disabled).toBe(true);
  });
});
