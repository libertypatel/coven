import { StoryLine } from '../hooks/useGame';
import { agentMeta } from '../ui/agents';

interface Props {
  story: StoryLine[];
  vote: 'approve' | 'reject' | null;
  complete: boolean;
}

export function StoryView({ story, vote, complete }: Props) {
  return (
    <div className="story">
      {story.map((l, i) => {
        const meta = agentMeta(l.agent);
        return (
          <article key={i} className={`message ${meta.cls}`}>
            <span className="avatar" aria-hidden="true">{meta.icon}</span>
            <div className="message-body">
              <em className="message-agent">{meta.label}:</em> <span className="message-text">{l.text}</span>
            </div>
          </article>
        );
      })}
      {vote && (
        <p className={`vote ${vote}`} role="status">
          Puzzle Checker votes:{' '}
          <strong className="pill">{vote === 'approve' ? 'approve ✅' : 'reject ❌'}</strong>
        </p>
      )}
      {complete && (
        <p className="escape" role="status">
          🕯️ You escaped The Haunting! The doors swing open and the night air greets you.
        </p>
      )}
    </div>
  );
}
