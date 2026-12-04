// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { RoomCard } from './RoomCard';

afterEach(cleanup);

const room = { filename: 'utility3.ts', lineCount: 14, complexityScore: 5, hasGhost: true };

function renderCard(overrides: Partial<typeof room> = {}, props: Record<string, unknown> = {}) {
  return render(
    <RoomCard
      room={{ ...room, ...overrides }}
      brightnessPct={55}
      onGhostClick={() => {}}
      hasReplayLog={false}
      {...props}
    />
  );
}

describe('RoomCard', () => {
  it('shows filename, line count and complexity', () => {
    renderCard();
    expect(screen.getByText('utility3.ts')).toBeTruthy();
    expect(screen.getByText(/Lines:/).parentElement?.textContent).toContain('14');
    expect(screen.getByText(/Complexity:/).parentElement?.textContent).toContain('5');
  });

  it('renders a ghost indicator when hasGhost is true and reports clicks', () => {
    const onGhostClick = vi.fn();
    renderCard({}, { onGhostClick });
    const btn = screen.getByRole('button', { name: /Exorcise utility3\.ts/ });
    expect(btn.textContent).toBe('👻');
    fireEvent.click(btn);
    expect(onGhostClick).toHaveBeenCalledWith('utility3.ts');
  });

  it('renders no ghost indicator when hasGhost is false', () => {
    const { container } = renderCard({ hasGhost: false });
    expect(screen.queryByRole('button', { name: /Exorcise/ })).toBeNull();
    expect(container.textContent).not.toContain('👻');
  });

  it('applies brightness to the background layer, not the whole card', () => {
    const { container } = renderCard();
    const card = container.querySelector('.room-card') as HTMLElement;
    expect(card.style.getPropertyValue('--room-brightness')).toBe('55%');
    expect(card.style.filter).toBe('');
  });

  it('shows the Replay button only when a replay log exists', () => {
    const onReplayClick = vi.fn();
    const { unmount } = renderCard({}, { onReplayClick });
    expect(screen.queryByRole('button', { name: /Replay/ })).toBeNull();
    unmount();
    renderCard({}, { hasReplayLog: true, onReplayClick });
    fireEvent.click(screen.getByRole('button', { name: /Replay/ }));
    expect(onReplayClick).toHaveBeenCalledWith('utility3.ts');
  });
});

describe('RoomCard replay button (10.1)', () => {
  it('is disabled and inert while that room is exorcising', () => {
    const onReplayClick = vi.fn();
    renderCard({}, { hasReplayLog: true, onReplayClick, isExorcising: true });
    const btn = screen.getByRole('button', { name: 'Replay exorcism for utility3.ts' }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.click(btn);
    expect(onReplayClick).not.toHaveBeenCalled();
  });

  it('is a keyboard-focusable button with a visible focus style', () => {
    renderCard({}, { hasReplayLog: true });
    const btn = screen.getByRole('button', { name: /Replay/ });
    btn.focus();
    expect(document.activeElement).toBe(btn);
    expect(readFileSync('src/components/RoomCard.css', 'utf8')).toMatch(/\.replay-button:focus-visible/);
  });
});

describe('RoomCard text contrast (Requirement 3.6)', () => {
  const css = readFileSync('src/components/RoomCard.css', 'utf8');
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const colorOf = (selector: string) =>
    new RegExp(`${selector.replace('.', '\\.')}\\s*{[^}]*?\\scolor:\\s*(#[0-9a-fA-F]{6})`).exec(css)![1];

  // Brightness only darkens the background, so the brightest gradient stop is the worst case.
  const gradient = /::before\s*{[^}]*linear-gradient\([^)]*\)/.exec(css)![0];
  const bgStops = gradient.match(/#[0-9a-fA-F]{6}/g)!;

  it.each(['.room-filename', '.room-stat', '.stat-label', '.replay-button'])(
    '%s meets 4.5:1 on the brightest background',
    (sel) => {
      const worst = Math.min(...bgStops.map((bg) => contrast(colorOf(sel), bg)));
      expect(worst).toBeGreaterThanOrEqual(4.5);
    }
  );
  it('shows a disabled in-progress ghost and ignores clicks while exorcising', () => {
    const onGhostClick = vi.fn();
    renderCard({}, { onGhostClick, isExorcising: true });
    const btn = screen.getByRole('button', { name: /Exorcising utility3\.ts/ }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.click(btn);
    expect(onGhostClick).not.toHaveBeenCalled();
  });
});
