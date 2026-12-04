import { StoryLine } from '../hooks/useGame';

interface Props {
  story: StoryLine[];
  vote: 'approve' | 'reject' | null;
  complete: boolean;
}

export function StoryView({ story, vote, complete }: Props) {
  return (
    <div className="story">
      {story.map((l, i) => (
        <p key={i}>
          <em>{l.agent.replace('_', ' ')}:</em> {l.text}
        </p>
      ))}
      {vote && (
        <p className={`vote ${vote}`} role="status">
          Puzzle Checker votes: <strong>{vote === 'approve' ? 'approve ✅' : 'reject ❌'}</strong>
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
