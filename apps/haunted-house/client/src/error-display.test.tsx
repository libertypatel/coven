// @vitest-environment jsdom
/**
 * Task 11.4: frontend error display, exercised end to end through the real API client
 * with only `fetch` and `EventSource` stubbed (Requirements 3.7, 5.4).
 */
import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, act, cleanup, waitFor } from '@testing-library/react';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  listeners = new Map<string, ((e: any) => void)[]>();
  closed = false;
  constructor(public url: string) {
    FakeEventSource.instances.push(this);
  }
  addEventListener(type: string, fn: (e: any) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  close() {
    this.closed = true;
  }
  fire(type: string, e: any = {}) {
    (this.listeners.get(type) ?? []).forEach((fn) => fn(e));
  }
}

const room = { filename: 'utility3.ts', lineCount: 50, complexityScore: 5, hasGhost: true };
const SECRET = 'ENOENT /secret/server/path stack trace';

const json = (body: unknown, status = 200, statusText = 'OK') =>
  Promise.resolve({ ok: status < 400, status, statusText, json: () => Promise.resolve(body) } as Response);

type Handler = (url: string, init?: RequestInit) => Promise<Response>;
let handler: Handler;

beforeEach(() => {
  FakeEventSource.instances = [];
  vi.stubGlobal('EventSource', FakeEventSource);
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => handler(String(url), init)));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const isRooms = (u: string) => u.endsWith('/rooms');
const isLog = (u: string) => u.endsWith('/log');

describe('GET /rooms failures (Req 3.7)', () => {
  it.each([
    [500, 'Internal Server Error'],
    [404, 'Not Found'],
  ])('shows a readable plain-text error and no Room cards on HTTP %i', async (status, text) => {
    handler = (u) => (isRooms(u) ? json({ error: SECRET }, status, text) : Promise.reject(new Error('Not Found')));
    render(<App />);
    const msg = await screen.findByText(/Failed to load rooms/);
    expect(msg.textContent).toContain(text);
    expect(msg.children).toHaveLength(0); // plain text, no markup
    expect(screen.queryByText(/secret/)).toBeNull(); // response body is never shown
    expect(screen.queryByText('👻')).toBeNull();
    expect(document.querySelector('.room-card')).toBeNull();
    expect(screen.getByRole('heading', { name: /Haunted House/ })).toBeTruthy(); // page still renders
  });

  it('does not crash on a network error and renders no rooms', async () => {
    handler = (u) => (isRooms(u) ? Promise.reject(new TypeError('Failed to fetch')) : Promise.reject(new Error('x')));
    render(<App />);
    expect(await screen.findByText(/Failed to load rooms/)).toBeTruthy();
    expect(screen.queryByText('👻')).toBeNull();
  });
});

describe('exorcism failures', () => {
  const startExorcism = async () => {
    render(<App />);
    await screen.findByText('👻');
    act(() => screen.getByText('👻').click());
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    const es = FakeEventSource.instances[0];
    act(() => es.fire('open'));
    return es;
  };
  const okRooms: Handler = (u) =>
    isRooms(u) ? json([room]) : isLog(u) ? json({}, 404, 'Not Found') : Promise.reject(new Error('unexpected ' + u));

  it.each([
    [500, 'Internal Server Error'],
    [404, 'Not Found'],
  ])('POST %i shows a generic message in the Séance Log, hides details, and stays usable', async (status, text) => {
    handler = (u, init) => (init?.method === 'POST' ? json({ error: SECRET }, status, text) : okRooms(u));
    await startExorcism();
    expect(await screen.findByText(/The exorcism failed\. Please try again\./)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/secret|ENOENT|Internal Server Error/);
    expect(screen.getByText('👻')).toBeTruthy();
    // usable again: a second attempt opens a new stream
    act(() => screen.getByText('👻').click());
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(2));
  });

  it('POST network error shows a generic message and keeps the ghost clickable', async () => {
    handler = (u, init) => (init?.method === 'POST' ? Promise.reject(new TypeError('Failed to fetch')) : okRooms(u));
    await startExorcism();
    expect(await screen.findByText(/The exorcism failed\. Please try again\./)).toBeTruthy();
    expect(screen.getByText('👻')).toBeTruthy();
    expect((screen.getByText('👻').closest('button') as HTMLButtonElement | null)?.disabled ?? false).toBe(false);
  });

  it('SSE connection failure shows one generic connection message, still POSTs, and recovers', async () => {
    handler = (u, init) => (init?.method === 'POST' ? json({ status: 'rejected', hasGhost: true }) : okRooms(u));
    render(<App />);
    await screen.findByText('👻');
    act(() => screen.getByText('👻').click());
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    const es = FakeEventSource.instances[0];
    act(() => es.fire('error'));
    act(() => es.fire('error'));
    expect(await screen.findAllByText(/Lost connection to the séance/)).toHaveLength(1);
    expect(es.closed).toBe(true);
    expect(document.body.textContent).not.toMatch(/SSE connection error/);
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([, i]) => (i as RequestInit)?.method === 'POST')).toBe(true));
    await waitFor(() => act(() => screen.getByText('👻').click()));
  });

  it('shows a server-sent error event as text and the UI resolves on done', async () => {
    handler = (u) => (u.includes('/exorcise/') && !isLog(u) ? new Promise(() => {}) : okRooms(u));
    render(<App />);
    await screen.findByText('👻');
    act(() => screen.getByText('👻').click());
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    const es = FakeEventSource.instances[0];
    act(() =>
      es.fire('message', {
        data: JSON.stringify({ type: 'error', timestamp: 't', payload: { message: 'Tests could not run' } }),
      })
    );
    expect(screen.getByText(/Error: Tests could not run/)).toBeTruthy();
    act(() => es.fire('done', { data: JSON.stringify({ hasGhost: true }) }));
    expect(screen.getByText(/Exorcism complete/)).toBeTruthy();
    expect(screen.getByText('👻')).toBeTruthy();
  });

  it('a malformed SSE message does not crash the app', async () => {
    handler = (u) => (u.includes('/exorcise/') && !isLog(u) ? new Promise(() => {}) : okRooms(u));
    render(<App />);
    await screen.findByText('👻');
    act(() => screen.getByText('👻').click());
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1));
    act(() => FakeEventSource.instances[0].fire('message', { data: '{not json' }));
    expect(await screen.findByText(/Lost connection to the séance/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Haunted House/ })).toBeTruthy();
  });
});

describe('replay fetch failures', () => {
  const setup = (replayStatus: number, statusText: string) => {
    let logCalls = 0;
    handler = (u) => {
      if (isRooms(u)) return json([{ ...room, hasGhost: false }]);
      if (isLog(u)) {
        logCalls++;
        return logCalls === 1 ? json([{ type: 'agent-thinking', timestamp: 't', payload: { agentId: 'a1' } }]) : json({ error: SECRET }, replayStatus, statusText);
      }
      return Promise.reject(new Error('unexpected'));
    };
  };

  it.each([
    [500, 'Internal Server Error'],
    [404, 'Not Found'],
  ])('HTTP %i shows a generic alert, hides details, no replay controls, and Replay can be retried', async (status, text) => {
    setup(status, text);
    render(<App />);
    const btn = await screen.findByRole('button', { name: /Replay exorcism for utility3\.ts/ });
    act(() => btn.click());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/replay could not be loaded/i);
    expect(document.body.textContent).not.toMatch(/secret|ENOENT|Internal Server Error/);
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
    // UI still usable: close the panel and click Replay again
    act(() => screen.getByRole('button', { name: 'Close Séance Log' }).click());
    expect(screen.queryByRole('alert')).toBeNull();
    act(() => (screen.getByRole('button', { name: /Replay exorcism for utility3\.ts/ }) as HTMLButtonElement).click());
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});

describe('ErrorBoundary', () => {
  const Boom: React.FC = () => {
    throw new Error(SECRET);
  };

  it('renders a generic message instead of a blank page and hides the error details', () => {
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>
    );
    expect(screen.getByRole('alert').textContent).toMatch(/Something went wrong/);
    expect(document.body.textContent).not.toMatch(/secret|ENOENT/);
    expect(console.error).toHaveBeenCalled();
  });

  it('renders children normally when nothing throws', () => {
    render(
      <ErrorBoundary>
        <p>fine</p>
      </ErrorBoundary>
    );
    expect(screen.getByText('fine')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('recovers via Try again once the child stops throwing', () => {
    let shouldThrow = true;
    const Flaky: React.FC = () => {
      if (shouldThrow) throw new Error('x');
      return <p>recovered</p>;
    };
    render(
      <ErrorBoundary>
        <Flaky />
      </ErrorBoundary>
    );
    shouldThrow = false;
    act(() => screen.getByRole('button', { name: 'Try again' }).click());
    expect(screen.getByText('recovered')).toBeTruthy();
  });
});
