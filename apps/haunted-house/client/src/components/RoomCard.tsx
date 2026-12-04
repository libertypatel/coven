/**
 * Individual room card component
 */

import React from 'react';
import { Room } from '../api/scanner-server';
import './RoomCard.css';

interface RoomCardProps {
  room: Room;
  brightnessPct: number;
  onGhostClick: (filename: string) => void;
  hasReplayLog: boolean;
  onReplayClick?: (filename: string) => void;
  /** True while an exorcism is running for this room. */
  isExorcising?: boolean;
}

export const RoomCard: React.FC<RoomCardProps> = ({
  room,
  brightnessPct,
  onGhostClick,
  hasReplayLog,
  onReplayClick,
  isExorcising = false,
}) => {
  // Brightness is applied to the background layer only (via ::before in CSS),
  // so text stays at full brightness and readable (Requirements 3.2, 3.6).
  const style = {
    '--room-brightness': `${brightnessPct}%`,
  } as React.CSSProperties;

  return (
    <div className="room-card" style={style}>
      <div className="room-card-header">
        <h2 className="room-filename">{room.filename}</h2>
        {room.hasGhost && (
          <button
            className={`ghost-button${isExorcising ? ' exorcising' : ''}`}
            onClick={() => {
              if (!isExorcising) onGhostClick(room.filename);
            }}
            disabled={isExorcising}
            aria-busy={isExorcising}
            title={isExorcising ? 'Exorcism in progress…' : 'Exorcise this ghost'}
            aria-label={
              isExorcising ? `Exorcising ${room.filename}` : `Exorcise ${room.filename}`
            }
          >
            {isExorcising ? '⏳' : '👻'}
          </button>
        )}
      </div>

      <div className="room-card-body">
        <p className="room-stat">
          <span className="stat-label">Lines:</span> {room.lineCount}
        </p>
        <p className="room-stat">
          <span className="stat-label">Complexity:</span> {room.complexityScore}
        </p>
      </div>

      {hasReplayLog && (
        <div className="room-card-footer">
          <button
            className="replay-button"
            onClick={() => {
              if (!isExorcising) onReplayClick?.(room.filename);
            }}
            disabled={isExorcising}
            title={isExorcising ? 'Exorcism in progress…' : undefined}
            aria-label={`Replay exorcism for ${room.filename}`}
          >
            Replay
          </button>
        </div>
      )}
    </div>
  );
};
