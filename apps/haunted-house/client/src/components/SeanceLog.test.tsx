import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { SeanceLog } from './SeanceLog';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const ts = '2024-01-01T00:00:00.000Z';

describe('SeanceLog', () => {
  it('shows an empty state when inactive with no events', () => {
    render(<SeanceLog events={[]} isActive={false} />);
    expect(screen.getByRole('status').textContent).toContain('Waiting for exorcism');
  });

  it('renders each event type with agent names and details', () => {
    render(
      <SeanceLog
        isActive
        events={[
          { type: 'agent-thinking', timestamp: ts, payload: { agentId: 'Diagnoser' } },
          { type: 'agent-message', timestamp: ts, payload: { agentId: 'Fixer', content: 'Use >= here' } },
          { type: 'vote-cast', timestamp: ts, payload: { agentId: 'Verifier', vote: 'approve' } },
          {
            type: 'vote-result',
            timestamp: ts,
            payload: {
              agentId: 'coven',
              decision: 'approved',
              votes: [
                { agentId: 'a', decision: 'approve' },
                { agentId: 'b', decision: 'approve' },
                { agentId: 'c', decision: 'reject' },
              ],
            },
          },
          { type: 'error', timestamp: ts, payload: { agentId: 'Fixer', message: 'boom' } },
        ]}
      />
    );
    const log = screen.getByRole('log');
    const text = log.textContent ?? '';
    expect(text).toContain('Agent Diagnoser is thinking');
    expect(text).toContain('Agent Fixer:');
    expect(text).toContain('Use >= here');
    expect(text).toContain('Agent Verifier votes: approve');
    expect(text).toContain('Vote result: approved (2 approve, 1 reject)');
    expect(text).toContain('Error: boom');
  });

  it('exposes a polite live region', () => {
    render(<SeanceLog isActive events={[]} />);
    expect(screen.getByRole('log').getAttribute('aria-live')).toBe('polite');
  });

  it('renders the done event', () => {
    render(<SeanceLog isActive events={[{ type: 'done', data: { hasGhost: false } }]} />);
    expect(screen.getByRole('log').textContent).toContain('Exorcised');
  });

  it('auto-scrolls to the latest event, but not while replaying', () => {
    const spy = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = spy;
    const events = [{ type: 'agent-thinking' as const, timestamp: ts, payload: { agentId: 'A' } }];
    const { rerender } = render(<SeanceLog isActive events={events} />);
    expect(spy).toHaveBeenCalledTimes(1);
    rerender(<SeanceLog isActive isReplaying events={[...events, ...events]} />);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
