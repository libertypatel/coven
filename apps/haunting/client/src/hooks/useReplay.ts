import { useCallback, useState } from 'react';
import { CovenEvent, fetchReplay } from '../api/game-server';

/** Loads the last turn's events and reveals them one at a time (Req 6.1). */
export function useReplay() {
  const [events, setEvents] = useState<CovenEvent[]>([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const begin = useCallback(async () => {
    setError(null);
    try {
      const log = await fetchReplay();
      setEvents(log);
      setCurrentIndex(log.length > 0 ? 0 : -1);
      setActive(true);
    } catch {
      setError('The replay could not be loaded.');
    }
  }, []);

  const next = useCallback(() => {
    setCurrentIndex((i) => (i < events.length - 1 ? i + 1 : i));
  }, [events.length]);

  const stop = useCallback(() => {
    setActive(false);
    setEvents([]);
    setCurrentIndex(-1);
  }, []);

  return { events, currentIndex, active, error, begin, next, stop };
}
