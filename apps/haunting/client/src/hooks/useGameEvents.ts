import { useEffect, useState } from 'react';
import { CovenEvent, openEvents } from '../api/game-server';

/** Live SSE events (Req 5.3) and a connection-lost flag (Req 5.5). */
export function useGameEvents() {
  const [events, setEvents] = useState<CovenEvent[]>([]);
  const [connectionLost, setConnectionLost] = useState(false);

  useEffect(() => {
    return openEvents({
      onEvent: (e) => setEvents((prev) => [...prev, e]),
      onOpen: () => setConnectionLost(false),
      onError: () => setConnectionLost(true),
    });
  }, []);

  return { events, connectionLost };
}
