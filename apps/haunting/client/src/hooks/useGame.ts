import { useCallback, useEffect, useState } from 'react';
import { GameSnapshot, CovenEvent, startGame, submitAnswer } from '../api/game-server';

export interface StoryLine {
  agent: string;
  text: string;
}

function toLines(events: CovenEvent[]): StoryLine[] {
  return events
    .filter((e) => e.type === 'agent-message')
    .map((e) => ({ agent: String(e.payload?.agentId ?? ''), text: String(e.payload?.content ?? '') }));
}

export function useGame() {
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [story, setStory] = useState<StoryLine[]>([]);
  const [vote, setVote] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const start = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await startGame();
      setSnapshot(r.snapshot);
      setStory(toLines(r.events));
      setVote(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the game');
    } finally {
      setBusy(false);
    }
  }, []);

  const answer = useCallback(async (text: string) => {
    setBusy(true);
    setError(null);
    try {
      const r = await submitAnswer(text);
      setSnapshot(r.snapshot);
      setVote(r.vote);
      setStory((prev) => [...prev, ...toLines(r.events)]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit answer');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void start();
  }, [start]);

  return { snapshot, story, vote, error, busy, start, answer };
}
