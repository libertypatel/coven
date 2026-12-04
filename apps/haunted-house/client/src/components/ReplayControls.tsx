import React from 'react';
import './ReplayControls.css';

interface ReplayControlsProps {
  /** Zero-based index of the event currently shown. */
  currentIndex: number;
  /** Total number of events in the replay log. */
  total: number;
  onNext: () => void;
}

/** Req 6.8, 6.9: Next button, progress, and a completion label once the last event is shown. */
export const ReplayControls: React.FC<ReplayControlsProps> = ({ currentIndex, total, onNext }) => {
  const isComplete = total > 0 && currentIndex >= total - 1;
  const shown = Math.min(Math.max(currentIndex + 1, 0), total);

  return (
    <div className="replay-controls">
      <button
        type="button"
        className="replay-controls__next"
        onClick={onNext}
        disabled={isComplete || total === 0}
      >
        Next
      </button>
      <span className="replay-controls__status" role="status" aria-live="polite">
        {total === 0 ? 'Loading…' : isComplete ? 'Replay complete' : `${shown} / ${total}`}
      </span>
    </div>
  );
};
