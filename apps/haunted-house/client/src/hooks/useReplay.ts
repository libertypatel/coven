import { useState, useEffect, useCallback } from 'react';
import { CovenEvent, fetchReplayLog } from '../api/scanner-server';

export const REPLAY_ERROR_MESSAGE = 'The replay could not be loaded. Please try again.';

export interface UseReplayResult {
  /** Full stored log. Empty until the fetch succeeds. */
  events: CovenEvent[];
  /** Index of the event currently shown (0 = first); -1 when no replay is loaded. */
  currentIndex: number;
  /** Generic user-facing message when the fetch failed; details go to console.error. */
  error: string | null;
  isLoading: boolean;
  /** Advance to the next event (no-op on the last one). */
  next: () => void;
}

/**
 * Fetches the stored log for `filename` (Req 6.5) and starts at the first event (Req 6.6).
 * Changing `attempt` refetches the same filename. Passing null leaves replay mode. Responses for a filename that is no longer current are ignored.
 */
export function useReplay(filename: string | null, attempt = 0): UseReplayResult {
  const [events, setEvents] = useState<CovenEvent[]>([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    setEvents([]);
    setCurrentIndex(-1);
    setError(null);
    if (!filename) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    Promise.resolve()
      .then(() => fetchReplayLog(filename))
      .then((log) => {
        if (cancelled) return;
        if (!Array.isArray(log) || log.length === 0) {
          setError(REPLAY_ERROR_MESSAGE);
        } else {
          setEvents(log);
          setCurrentIndex(0);
        }
        setIsLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load replay log:', err);
        setError(REPLAY_ERROR_MESSAGE);
        setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filename, attempt]);

  const next = useCallback(() => {
    setCurrentIndex((i) => (i >= 0 && i < events.length - 1 ? i + 1 : i));
  }, [events.length]);

  return { events, currentIndex, error, isLoading, next };
}
