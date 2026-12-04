// @vitest-environment jsdom
/**
 * Task 11.5: accessibility & contrast checks (Requirement 3.6).
 * Contrast pairs are taken from the real CSS / inline styles; the brightness test reads index.html and the CSS files.
 */
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, cleanup, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import axe from 'axe-core';

vi.mock('./api/scanner-server', () => ({
  fetchRooms: vi.fn(),
  triggerExorcism: vi.fn(),
  subscribeToExorcismEvents: vi.fn(),
  fetchReplayLog: vi.fn(),
}));
import { fetchRooms, triggerExorcism, subscribeToExorcismEvents, fetchReplayLog } from './api/scanner-server';
import App from './App';

afterEach(cleanup);

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const blend = (fg: RGB, a: number, bg: RGB): RGB => fg.map((v, i) => v * a + bg[i] * (1 - a)) as RGB;
const lum = (c: RGB) => {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: RGB, b: RGB) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const PAGE = hex('#1a1a1a'); // lightest point of the body gradient
const PANEL: RGB = blend([10, 10, 20], 0.9, PAGE); // Séance panel (App.tsx inline)
const LOG: RGB = blend([0, 0, 0], 0.6, PANEL); // .seance-log over the panel
const HEADER: RGB = blend([0, 0, 0], 0.5, hex('#0f0f0f'));
// Brightness filter only touches the ::before layer; its lightest possible result is
// the gradient end colour at 100% brightness, which is the worst case for light text.
const CARD = hex('#3a3a52');
const entry = (a: number): RGB => blend([255, 255, 255], a, LOG);
const tint = (c: RGB, a: number, bg: RGB) => blend(c, a, bg);

const normalText: [string, RGB, RGB][] = [
  ['subtitle #a0a0c0 on header', hex('#a0a0c0'), HEADER],
  ['h1 #ffffff on header', hex('#ffffff'), HEADER],
  ['panel title #c8c8ff', hex('#c8c8ff'), PANEL],
  ['replay filename #a0a0c0', hex('#a0a0c0'), PANEL],
  ['close button #b8b8d0', hex('#b8b8d0'), PANEL],
  ['loading replay #a0a0c0', hex('#a0a0c0'), PANEL],
  ['replay error #ff8888', hex('#ff8888'), PANEL],
  ['grid error #ff8080', hex('#ff8080'), PAGE],
  ['room filename #e8e8ff on card', hex('#e8e8ff'), CARD],
  ['room stat #b8b8d0 on card', hex('#b8b8d0'), CARD],
  ['stat label #c8c8e0 on card', hex('#c8c8e0'), CARD],
  ['replay button #a8c8ff', hex('#a8c8ff'), tint(hex('#6496ff'), 0.2, CARD)],
  ['replay button hover #d8e8ff', hex('#d8e8ff'), tint(hex('#6496ff'), 0.35, CARD)],
  ['next button #d6e4ff', hex('#d6e4ff'), hex('#1f3358')],
  ['next button hover #d6e4ff', hex('#d6e4ff'), hex('#2a4474')],
  ['replay status #c0c0d8', hex('#c0c0d8'), PANEL],
  ['empty log #a8a8c8', hex('#a8a8c8'), LOG],
  ['log entry #d8d8f0', hex('#d8d8f0'), entry(0.04)],
  ['current replay entry #d8d8f0', hex('#d8d8f0'), tint(hex('#9d4edd'), 0.12, LOG)],
  ['thinking #9898b8', hex('#9898b8'), entry(0.04)],
  ['message strong #c0c0ff', hex('#c0c0ff'), entry(0.04)],
  ['vote #c0d8ff', hex('#c0d8ff'), entry(0.04)],
  ['error entry #ff8080', hex('#ff8080'), tint(hex('#ff5050'), 0.08, LOG)],
  ['done entry #80ff80', hex('#80ff80'), tint(hex('#50ff50'), 0.08, LOG)],
];

describe('WCAG contrast (Req 3.6)', () => {
  it.each(normalText)('%s meets 4.5:1', (_n, fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('room text stays readable at every complexity brightness level (10%..100%)', () => {
    const base = [hex('#2d2d44'), hex('#3a3a52')];
    const texts = ['#e8e8ff', '#b8b8d0', '#c8c8e0'].map(hex);
    for (let pct = 10; pct <= 100; pct += 10) {
      for (const stop of base) {
        const bg = stop.map((v) => Math.min(255, v * (pct / 100))) as RGB;
        for (const t of texts) expect(ratio(t, bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('UI component boundaries meet 3:1 (focus ring, card border)', () => {
    expect(ratio(hex('#ffd479'), PANEL)).toBeGreaterThanOrEqual(3);
    expect(ratio(hex('#ffffff'), CARD)).toBeGreaterThanOrEqual(3);
    expect(ratio(hex('#ffd479'), CARD)).toBeGreaterThanOrEqual(3);
    expect(ratio(hex('#6c93e0'), PANEL)).toBeGreaterThanOrEqual(3); // next button border
  });
});

describe('static a11y requirements', () => {
  const read = (p: string) => readFileSync(resolve(__dirname, p), 'utf8');
  it('sets page language and title', () => {
    const html = read('../index.html');
    expect(html).toMatch(/<html[^>]*\slang="en"/);
    expect(html).toMatch(/<title>[^<]+<\/title>/);
  });
  it('has focus-visible styles and reduced-motion handling', () => {
    expect(read('index.css')).toMatch(/button:focus-visible/);
    expect(read('index.css')).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*animation: none/);
    expect(read('components/RoomCard.css')).toMatch(/\.ghost-button:focus-visible/);
  });
  it('does not rely on color alone for the ghost indicator (emoji + accessible name)', () => {
    const tsx = read('components/RoomCard.tsx');
    expect(tsx).toMatch(/aria-label=/);
    expect(tsx).toMatch(/👻/);
  });
});

describe('axe-core on the rendered App', () => {
  const room = { filename: 'utility3.ts', lineCount: 50, complexityScore: 5, hasGhost: true };
  const room2 = { filename: 'utility1.ts', lineCount: 10, complexityScore: 1, hasGhost: false };
  // jsdom cannot compute colors/layout, so contrast is covered by the tests above.
  const audit = async () => {
    const r = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`);
  };
  let emit: (e: unknown) => void = () => {};
  const setup = (opts: { replay?: boolean } = {}) => {
    vi.clearAllMocks();
    vi.mocked(fetchRooms).mockResolvedValue([room, room2]);
    vi.mocked(triggerExorcism).mockImplementation(() => new Promise(() => {}));
    vi.mocked(subscribeToExorcismEvents).mockImplementation((_f, onEv, _e, _c, onOpen) => {
      emit = (e) => onEv(e as any);
      onOpen?.();
      return vi.fn();
    });
    vi.mocked(fetchReplayLog).mockImplementation(() =>
      opts.replay
        ? Promise.resolve([
            { type: 'agent-thinking', payload: { agentId: 'a' } },
            { type: 'agent-message', payload: { agentId: 'a', content: 'hi' } },
          ] as any)
        : Promise.reject(new Error('Not Found'))
    );
  };

  it('loaded state has no violations', async () => {
    setup();
    render(<App />);
    await screen.findByLabelText('Exorcise utility3.ts');
    expect(await audit()).toEqual([]);
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 2 }).length).toBe(2);
  });

  it('exorcising state (with log and error) has no violations', async () => {
    setup();
    render(<App />);
    const ghost = await screen.findByLabelText('Exorcise utility3.ts');
    act(() => ghost.click());
    act(() => emit({ type: 'agent-thinking', payload: { agentId: 'x' } }));
    act(() => emit({ type: 'error', message: 'boom' }));
    await screen.findByRole('log');
    expect(await audit()).toEqual([]);
    expect((screen.getByLabelText('Exorcising utility3.ts') as HTMLButtonElement).disabled).toBe(true);
  });

  it('replaying state has no violations', async () => {
    setup({ replay: true });
    render(<App />);
    const btn = await screen.findAllByLabelText('Replay exorcism for utility3.ts');
    act(() => btn[0].click());
    await waitFor(() => expect(screen.getByText('Next')).toBeTruthy());
    expect(await audit()).toEqual([]);
    expect(screen.getByLabelText('Close Séance Log')).toBeTruthy();
  });

  it('error state has no violations', async () => {
    setup();
    vi.mocked(fetchRooms).mockRejectedValue(new Error('down'));
    render(<App />);
    await screen.findByRole('alert');
    expect(await audit()).toEqual([]);
  });
});
