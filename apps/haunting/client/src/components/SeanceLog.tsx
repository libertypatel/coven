import { CovenEvent } from '../api/game-server';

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

interface Props {
  events: CovenEvent[];
  connectionLost: boolean;
  replaying?: boolean;
}

export function SeanceLog({ events, connectionLost, replaying = false }: Props) {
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
          return text ? (
            <div key={i} className={`entry ${e.type}`}>
              {text}
            </div>
          ) : null;
        })}
      </div>
    </aside>
  );
}
