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
      <button type="button" onClick={onReplay} disabled={!canReplay}>
        Replay last turn
      </button>
    );
  }
  const done = currentIndex >= total - 1;
  return (
    <div className="replay-controls">
      <button type="button" onClick={onNext} disabled={done}>
        Next
      </button>
      <span role="status">{done ? 'Replay complete' : `${currentIndex + 1} / ${total}`}</span>
      <button type="button" onClick={onStop}>
        Back to live
      </button>
    </div>
  );
}
