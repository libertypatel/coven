/**
 * Grid of mansion rooms
 */

import React, { useMemo } from 'react';
import { Room } from '../api/scanner-server';
import { RoomCard } from './RoomCard';
import { calculateBrightness } from './brightness';
import './MansionGrid.css';

interface MansionGridProps {
  rooms: Room[];
  loading: boolean;
  error: Error | null;
  replayLogs: Set<string>;
  exorcising?: Set<string>;
  onGhostClick: (filename: string) => void;
  onReplayClick: (filename: string) => void;
}

export const MansionGrid: React.FC<MansionGridProps> = ({
  rooms,
  loading,
  error,
  replayLogs,
  exorcising,
  onGhostClick,
  onReplayClick,
}) => {
  const { minComplexity, maxComplexity } = useMemo(() => {
    if (rooms.length === 0) return { minComplexity: 0, maxComplexity: 0 };
    const scores = rooms.map((room) => room.complexityScore);
    return { minComplexity: Math.min(...scores), maxComplexity: Math.max(...scores) };
  }, [rooms]);

  if (loading) {
    return (
      <div className="mansion-grid loading-state" role="status">
        <div className="loading-spinner" aria-hidden="true" />
        <p>Loading mansion rooms...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mansion-grid error-state">
        <p className="error-message" role="alert">Failed to load rooms: {error.message}</p>
      </div>
    );
  }

  if (rooms.length === 0) {
    return (
      <div className="mansion-grid empty-state">
        <p>No rooms found in the mansion.</p>
      </div>
    );
  }

  return (
    <div className="mansion-grid">
      {rooms.map((room) => (
        <RoomCard
          key={room.filename}
          room={room}
          brightnessPct={calculateBrightness(room.complexityScore, minComplexity, maxComplexity)}
          onGhostClick={onGhostClick}
          hasReplayLog={replayLogs.has(room.filename)}
          onReplayClick={onReplayClick}
          isExorcising={exorcising?.has(room.filename) ?? false}
        />
      ))}
    </div>
  );
};
