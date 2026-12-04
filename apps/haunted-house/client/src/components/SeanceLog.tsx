/**
 * Séance log panel for displaying exorcism events
 */

import React, { useEffect, useRef } from 'react';
import { CovenEvent } from '../api/scanner-server';
import './SeanceLog.css';

interface SeanceLogProps {
  events: (CovenEvent | { type: 'done'; data: { hasGhost: boolean } } | { type: 'error'; message: string })[];
  isActive: boolean;
  currentReplayIndex?: number;
  isReplaying?: boolean;
}

export const SeanceLog: React.FC<SeanceLogProps> = ({
  events,
  isActive,
  currentReplayIndex = -1,
  isReplaying = false,
}) => {
  const logsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Auto-scroll to latest event
    if (!isReplaying && logsEndRef.current && typeof logsEndRef.current.scrollIntoView === 'function') {
      logsEndRef.current.scrollIntoView({
        behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
    }
  }, [events, isReplaying]);

  const renderEvent = (event: any, index: number) => {
    const agentName = String(event.payload?.agentId ?? 'unknown');
    const isCurrentReplay = isReplaying && index === currentReplayIndex;

    switch (event.type) {
      case 'agent-thinking':
        return (
          <div key={index} className={`log-entry thinking ${isCurrentReplay ? 'current-replay' : ''}`}>
            <span className="event-icon" aria-hidden="true">🤔</span>
            <span>Agent {agentName} is thinking…</span>
          </div>
        );

      case 'agent-message':
        return (
          <div key={index} className={`log-entry message ${isCurrentReplay ? 'current-replay' : ''}`}>
            <span className="event-icon" aria-hidden="true">💬</span>
            <div className="message-content">
              <strong>Agent {agentName}:</strong>
              <p>{event.payload.content}</p>
            </div>
          </div>
        );

      case 'vote-cast':
        return (
          <div key={index} className={`log-entry vote ${isCurrentReplay ? 'current-replay' : ''}`}>
            <span className="event-icon" aria-hidden="true">🗳️</span>
            <span>
              Agent {agentName} votes: <strong>{event.payload.vote}</strong>
            </span>
          </div>
        );

      case 'vote-result':
        const decision = event.payload.decision;
        const voteList: { decision?: string }[] = Array.isArray(event.payload.votes) ? event.payload.votes : [];
        const approveCount = voteList.filter((v) => v.decision === 'approve').length;
        const rejectCount = voteList.filter((v) => v.decision === 'reject').length;
        const decisionIcon = decision === 'approved' ? '✅' : '❌';
        return (
          <div key={index} className={`log-entry result ${isCurrentReplay ? 'current-replay' : ''}`}>
            <span className="event-icon" aria-hidden="true">{decisionIcon}</span>
            <span>
              Vote result: <strong>{decision}</strong> ({approveCount} approve, {rejectCount} reject)
            </span>
          </div>
        );

      case 'error':
        return (
          <div key={index} className={`log-entry error ${isCurrentReplay ? 'current-replay' : ''}`}>
            <span className="event-icon" aria-hidden="true">⚠️</span>
            <span>Error: {event.payload?.message || event.message}</span>
          </div>
        );

      case 'done':
        const ghostStatus = event.data.hasGhost ? '👻 Still haunted' : '✨ Exorcised!';
        return (
          <div key={index} className={`log-entry done ${isCurrentReplay ? 'current-replay' : ''}`}>
            <span className="event-icon" aria-hidden="true">🎉</span>
            <span>Exorcism complete: {ghostStatus}</span>
          </div>
        );

      default:
        return (
          <div key={index} className={`log-entry ${isCurrentReplay ? 'current-replay' : ''}`}>
            <span>Unknown event: {event.type}</span>
          </div>
        );
    }
  };

  if (!isActive && events.length === 0) {
    return (
      <div className="seance-log empty" role="status">
        <p>Waiting for exorcism...</p>
      </div>
    );
  }

  return (
    <div className="seance-log">
      <div className="log-container" role="log" aria-live="polite" aria-label="Séance log">
        {events.map((event, index) => renderEvent(event, index))}
        <div ref={logsEndRef} />
      </div>
    </div>
  );
};
