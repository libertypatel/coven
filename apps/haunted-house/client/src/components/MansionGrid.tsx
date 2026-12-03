/**
 * Grid of mansion rooms
 */

import React, { useMemo } from 'react';
import { Room } from '../api/scanner-server';
import { RoomCard } from './RoomCard';
import './MansionGrid.css';

interface MansionGridProps {
  rooms: Room[];
  loading: boolean;
  error: Error | null;
  replayLogs: Set<string>;
  onGhostClick: (filename: string) => void;
  onReplayClick: (filename: string) => void;
}

export const MansionGrid: React.FC<MansionGridProps> = ({
  rooms,
  loading,
  error,
  replayLogs,
  onGhostClick,
  onReplayClick,
}) => {
  const complexityScores = useMemo(
    () => rooms.map((room) => room.complexityScore),
    [rooms]
  );

  const minComplexity = Math.min(...complexityScores);
  const maxComplexity = Math.max(...complexityScores);

  const calculateBrightness = (score: number): number => {
    if (minComplexity === maxComplexity) {
      return 100; // All rooms equally bright
    }

    // Linear interpolation: minComplexity -> 100%, maxComplexity -> 10%
    const range = maxComplexity - minComplexity;
    const normalized = (score - minComplexity) / range;
    return 100 - normalized * 90; // 100% at min, 10% at max
  };

  if (loading) {
    return (
      <div className="mansion-grid loading-state">
        <div className="loading-spinner" />
        <p>Loading mansion rooms...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mansion-grid error-state">
        <p className="error-message">Failed to load rooms: {error.message}</p>
      </div>
    );
  }

  return (
    <div className="mansion-grid">
      {rooms.map((room) => (
        <RoomCard
          key={room.filename}
          room={room}
          brightnessPct={calculateBrightness(room.complexityScore)}
          onGhostClick={onGhostClick}
          hasReplayLog={replayLogs.has(room.filename)}
          onReplayClick={onReplayClick}
        />
      ))}
    </div>
  );
};
