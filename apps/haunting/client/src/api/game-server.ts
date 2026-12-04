export interface CovenEvent {
  type: string;
  payload?: Record<string, any>;
  [key: string]: any;
}

export interface GameSnapshot {
  currentRoom: 1 | 2 | 3;
  turnCount: number;
  solvedRooms: boolean[];
  complete: boolean;
}

export interface StartResponse {
  snapshot: GameSnapshot;
  events: CovenEvent[];
}

export interface AnswerResponse extends StartResponse {
  matched: boolean;
  vote: 'approve' | 'reject';
}

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? `Request failed (${res.status})`);
  return data as T;
}

export const startGame = () => post<StartResponse>('/game/start');
export const submitAnswer = (answer: string) => post<AnswerResponse>('/game/answer', { answer });

export async function fetchReplay(): Promise<CovenEvent[]> {
  const res = await fetch('/game/replay');
  if (!res.ok) throw new Error(`Replay failed (${res.status})`);
  return res.json();
}

/** Opens the SSE stream. Returns a close function. */
export function openEvents(handlers: {
  onEvent: (e: CovenEvent) => void;
  onOpen: () => void;
  onError: () => void;
}): () => void {
  const es = new EventSource('/game/events');
  es.onopen = handlers.onOpen;
  es.onmessage = (m) => {
    try {
      handlers.onEvent(JSON.parse(m.data));
    } catch {
      /* ignore malformed event */
    }
  };
  es.onerror = handlers.onError;
  return () => es.close();
}
