interface Props {
  canReplay: boolean;
  active: boolean;
  currentIndex: number;
  total: number;
  onReplay: () => void;
  onNext: () => void;
  onStop: () => void;
}

export function ReplayControls({ canReplay, active, currentIndex, total, onReplay, onNext, onStop }: Props) {
  if (!active) {
    return (
      <div className="replay-controls">
        <button type="button" className="secondary" onClick={onReplay} disabled={!canReplay}>
          ⟲ Replay last turn
        </button>
      </div>
    );
  }
  const done = currentIndex >= total - 1;
  return (
    <div className="replay-controls">
      <button type="button" onClick={onNext} disabled={done}>
        Next
      </button>
      <span role="status" className="replay-status">{done ? 'Replay complete' : `${currentIndex + 1} / ${total}`}</span>
      <button type="button" className="secondary" onClick={onStop}>
        Back to live
      </button>
    </div>
  );
}
