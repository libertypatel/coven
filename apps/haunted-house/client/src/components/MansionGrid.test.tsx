// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MansionGrid } from './MansionGrid';

afterEach(cleanup);

const rooms = [
  { filename: 'utility1.ts', lineCount: 10, complexityScore: 2, hasGhost: false },
  { filename: 'utility3.ts', lineCount: 14, complexityScore: 8, hasGhost: true },
];

function renderGrid(props: Partial<React.ComponentProps<typeof MansionGrid>> = {}) {
  return render(
    <MansionGrid
      rooms={rooms}
      loading={false}
      error={null}
      replayLogs={new Set()}
      onGhostClick={() => {}}
      onReplayClick={() => {}}
      {...props}
    />
  );
}

describe('MansionGrid', () => {
  it('renders a card per room', () => {
    renderGrid();
    expect(screen.getByText('utility1.ts')).toBeTruthy();
    expect(screen.getByText('utility3.ts')).toBeTruthy();
  });

  it('shows a loading indicator and no rooms while loading', () => {
    renderGrid({ loading: true, rooms: [] });
    expect(screen.getByText(/Loading/)).toBeTruthy();
  });

  it('shows the error message and no rooms on error', () => {
    renderGrid({ error: new Error('boom') });
    expect(screen.getByText(/boom/)).toBeTruthy();
    expect(screen.queryByText('utility1.ts')).toBeNull();
  });

  it('shows an empty state without crashing for no rooms', () => {
    renderGrid({ rooms: [] });
    expect(screen.getByText(/No rooms/)).toBeTruthy();
  });

  it('passes onGhostClick and onReplayClick through', () => {
    const onGhost = vi.fn();
    const onReplay = vi.fn();
    renderGrid({ onGhostClick: onGhost, onReplayClick: onReplay, replayLogs: new Set(['utility1.ts']) });
    fireEvent.click(screen.getByLabelText('Exorcise utility3.ts'));
    expect(onGhost).toHaveBeenCalledWith('utility3.ts');
    fireEvent.click(screen.getByText(/Replay/));
    expect(onReplay).toHaveBeenCalledWith('utility1.ts');
  });
});
