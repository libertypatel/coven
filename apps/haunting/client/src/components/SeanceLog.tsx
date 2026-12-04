import { CovenEvent } from '../api/game-server';
import { agentMeta } from '../ui/agents';

function describe(e: CovenEvent): string | null {
  const p = e.payload ?? {};
  const agent = String(p.agentId ?? 'unknown');
  switch (e.type) {
    case 'agent-thinking':
      return `${agent} is thinking…`;
    case 'agent-message':
      return `${agent}: ${p.content}`;
    case 'vote-cast':
      return `${agent} votes: ${p.vote}`;
    case 'vote-result':
      return `Vote result: ${p.decision}`;
    case 'error':
      return `Error (${agent}): ${p.message}`;
    default:
      return null;
  }
}

function timeOf(e: CovenEvent): string {
  const d = e.timestamp ? new Date(e.timestamp) : null;
  return d && !isNaN(d.getTime()) ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
}

interface Props {
  events: CovenEvent[];
  connectionLost: boolean;
  replaying?: boolean;
}

export function SeanceLog({ events, connectionLost, replaying = false }: Props) {
  const last = events.length - 1;
  return (
    <aside className="seance-log" aria-label="Séance log">
      <h2>Séance Log{replaying ? ' (replay)' : ''}</h2>
      {connectionLost && (
        <p className="lost" role="alert">
          Connection lost. The spirits can no longer be heard.
        </p>
      )}
      <div role="log" aria-live="polite">
        {events.map((e, i) => {
          const text = describe(e);
          if (!text) return null;
          const meta = agentMeta(String(e.payload?.agentId ?? ''));
          return (
            <div key={i} className={`entry ${e.type} ${meta.cls}${i === last ? ' newest' : ''}`}>
              <span className="dot" aria-hidden="true" />
              <span className="entry-text">{text}</span>
              <time className="entry-time">{timeOf(e)}</time>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
