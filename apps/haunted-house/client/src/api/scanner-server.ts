/**
 * API client for Scanner Server endpoints
 */

export interface Room {
  filename: string;
  lineCount: number;
  complexityScore: number;
  hasGhost: boolean;
}

export interface CovenEvent {
  type: 'agent-thinking' | 'agent-message' | 'vote-cast' | 'vote-result' | 'error';
  timestamp: string;
  payload: Record<string, unknown>;
}

const BASE_URL = (import.meta as any).env?.VITE_SCANNER_URL || 'http://localhost:3001';

/**
 * Fetch the list of rooms from the scanner server
 */
export async function fetchRooms(): Promise<Room[]> {
  const response = await fetch(`${BASE_URL}/rooms`);
  if (!response.ok) {
    throw new Error(`Failed to fetch rooms: ${response.statusText}`);
  }
  return response.json();
}

/**
 * Trigger an exorcism for a specific file
 */
export async function triggerExorcism(filename: string): Promise<{ status: 'approved' | 'rejected'; hasGhost: boolean }> {
  const response = await fetch(`${BASE_URL}/exorcise/${filename}`, {
    method: 'POST',
  });
  if (!response.ok) {
    throw new Error(`Failed to trigger exorcism: ${response.statusText}`);
  }
  return response.json();
}

/**
 * Subscribe to real-time SSE events during exorcism
 */
export function subscribeToExorcismEvents(
  filename: string,
  onEvent: (event: CovenEvent | { type: 'done'; data: { hasGhost: boolean } }) => void,
  onError: (error: Error) => void,
  onComplete: () => void,
  onOpen?: () => void
): () => void {
  const eventSource = new EventSource(`${BASE_URL}/exorcise/${filename}/events`);

  if (onOpen) {
    eventSource.addEventListener('open', () => onOpen());
  }

  eventSource.addEventListener('message', (e) => {
    try {
      const event = JSON.parse(e.data);
      onEvent(event);
    } catch (err) {
      onError(err instanceof Error ? err : new Error('Failed to parse event'));
    }
  });

  eventSource.addEventListener('done', (e) => {
    try {
      const data = JSON.parse(e.data);
      onEvent({ type: 'done', data });
      onComplete();
      eventSource.close();
    } catch (err) {
      onError(err instanceof Error ? err : new Error('Failed to parse done event'));
    }
  });

  eventSource.addEventListener('error', () => {
    onError(new Error('SSE connection error'));
    eventSource.close();
    onComplete();
  });

  // Return cleanup function
  return () => {
    eventSource.close();
  };
}

/**
 * Fetch the replay log for a completed exorcism
 */
export async function fetchReplayLog(filename: string): Promise<CovenEvent[]> {
  const response = await fetch(`${BASE_URL}/exorcise/${filename}/log`);
  if (!response.ok) {
    throw new Error(`Failed to fetch replay log: ${response.statusText}`);
  }
  return response.json();
}
