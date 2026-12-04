// @vitest-environment jsdom
import React, { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ReplayControls } from './ReplayControls';

afterEach(cleanup);

const nextButton = () => screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement;

describe('ReplayControls', () => {
  it('shows progress and an enabled Next button before the last event', () => {
    render(<ReplayControls currentIndex={0} total={3} onNext={() => {}} />);
    expect(screen.getByRole('status').textContent).toBe('1 / 3');
    expect(nextButton().disabled).toBe(false);
  });

  it('calls onNext exactly once per click', () => {
    const onNext = vi.fn();
    render(<ReplayControls currentIndex={0} total={3} onNext={onNext} />);
    fireEvent.click(nextButton());
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('disables Next and shows "Replay complete" on the final event', () => {
    const onNext = vi.fn();
    render(<ReplayControls currentIndex={2} total={3} onNext={onNext} />);
    expect(nextButton().disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toBe('Replay complete');
    fireEvent.click(nextButton());
    expect(onNext).not.toHaveBeenCalled();
  });

  it('treats a single-event log as complete immediately', () => {
    render(<ReplayControls currentIndex={0} total={1} onNext={() => {}} />);
    expect(nextButton().disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toBe('Replay complete');
  });

  it('advances one event per click and never past the last', () => {
    const Harness = () => {
      const [i, setI] = useState(0);
      return <ReplayControls currentIndex={i} total={3} onNext={() => setI((n) => Math.min(n + 1, 2))} />;
    };
    render(<Harness />);
    fireEvent.click(nextButton());
    expect(screen.getByRole('status').textContent).toBe('2 / 3');
    fireEvent.click(nextButton());
    expect(screen.getByRole('status').textContent).toBe('Replay complete');
    fireEvent.click(nextButton());
    expect(screen.getByRole('status').textContent).toBe('Replay complete');
  });

  it('is a polite live region', () => {
    render(<ReplayControls currentIndex={0} total={2} onNext={() => {}} />);
    expect(screen.getByRole('status').getAttribute('aria-live')).toBe('polite');
  });
});
