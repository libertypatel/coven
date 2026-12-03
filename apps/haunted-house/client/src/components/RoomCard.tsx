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
}

export const RoomCard: React.FC<RoomCardProps> = ({
  room,
  brightnessPct,
  onGhostClick,
  hasReplayLog,
  onReplayClick,
}) => {
  const style = {
    filter: `brightness(${brightnessPct}%)`,
  };

  return (
    <div className="room-card" style={style}>
      <div className="room-card-header">
        <h3 className="room-filename">{room.filename}</h3>
        {room.hasGhost && (
          <button
            className="ghost-button"
            onClick={() => onGhostClick(room.filename)}
            title="Exorcise this ghost"
            aria-label={`Exorcise ${room.filename}`}
          >
            👻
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
            onClick={() => onReplayClick?.(room.filename)}
            aria-label={`Replay exorcism for ${room.filename}`}
          >
            Replay
          </button>
        </div>
      )}
    </div>
  );
};
