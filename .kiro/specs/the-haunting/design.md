# Design Document

## Overview

The Haunting is a small single-player text escape room built on the Coven framework, mirroring the structure of the existing `apps/haunted-house` app: an Express server exposing REST + SSE endpoints, and a React/Vite client with a story view, room tracker, and a Séance Log side panel fed by live events. It lives in `apps/haunting`, runs on port 3002, and shares the `@coven/coven` package for `Agent`, `Coven`, `ChatProvider`, and event types.

The core design problem flagged by the requirements is that `MockProvider` from `@coven/coven` is a fixed FIFO queue that throws `QueueExhaustedError` once consumed — fine for a single bounded exorcism run, but wrong for a game where the player can submit unlimited wrong answers per room (Requirement 2.4) and never exhaust the script. The Haunting server therefore does not hand `MockProvider` directly to its agents. Instead it introduces a **`ScriptedProvider`**: a `ChatProvider` implementation keyed by `(room, agentId, outcome)` that looks up a response in a fixed table and returns it every time that key is requested, so the full three-room game can be replayed indefinitely without exhausting anything.

## Architecture

```
apps/haunting/
  server/
    index.ts                   # Express app, port 3002, SSE headers, routes
    src/
      lib/
        rooms.ts                # 3 Room definitions (description, riddle, accepted answers)
        riddle-matcher.ts       # pure matchAnswer(answer, acceptedAnswers): boolean
        game-state.ts           # GameState class: room index, turn count, complete flag
        scripted-provider.ts    # ScriptedProvider (keyed, non-exhausting ChatProvider)
        provider-select.ts      # chooses ScriptedProvider or LLMProvider from env (mirrors llm-provider.ts)
        agents.ts               # builds Game_Master, Ghost, Puzzle_Checker Agent instances
        sse-manager.ts          # reused pattern from haunted-house (per-session client registry)
        turn.ts                 # orchestrates one turn: match -> vote -> narrate -> hint -> events
      routes/
        game.ts                 # POST /game/start, POST /game/answer, GET /game/events, GET /game/replay
  client/
    src/
      api/game-server.ts        # fetch wrappers + EventSource for SSE
      components/
        StoryView.tsx           # room description + narration
        RoomTracker.tsx         # current room / solved state
        AnswerForm.tsx          # answer input
        SeanceLog.tsx           # reused pattern: renders Agent_Events
        ReplayControls.tsx      # reused pattern: Next button + progress
      hooks/
        useGame.ts              # game state, start/submit calls
        useGameEvents.ts        # SSE subscription (mirrors useExorcism's event handling)
        useReplay.ts            # reused pattern: fetch last-turn log, step through
```

This mirrors `haunted-house`'s separation: `routes/` for HTTP/SSE wiring, `lib/` for pure/orchestration logic, `hooks/` for client data-fetching, `components/` for rendering. Single in-memory `GameState` instance per server process (no persistence, no multi-session — out of scope per the introduction).

## Components and Interfaces

### Room and Riddle_Matcher

```typescript
interface Room {
  id: 1 | 2 | 3;
  description: string;
  riddle: string;
  acceptedAnswers: string[];
}

const ROOMS: readonly [Room, Room, Room] = [ /* three fixed rooms */ ];

/** Pure function. Trims and lower-cases both sides before comparing. */
function matchAnswer(answer: string, acceptedAnswers: string[]): boolean {
  const normalized = answer.trim().toLowerCase();
  return acceptedAnswers.some((a) => a.trim().toLowerCase() === normalized);
}
```

### Game_State

```typescript
interface GameStateSnapshot {
  currentRoom: 1 | 2 | 3;
  turnCount: number;
  solvedRooms: boolean[];   // length 3
  complete: boolean;
}

class GameState {
  constructor();                           // currentRoom=1, turnCount=0, complete=false
  snapshot(): GameStateSnapshot;
  /** Returns the match outcome and advances state. Throws GameCompleteError if already complete. */
  submitAnswer(answer: string): { matched: boolean; snapshot: GameStateSnapshot };
}
```

`submitAnswer` is the single state-transition entry point: it rejects empty-after-trim input (Req 2.5) without mutating turn count, rejects all input once `complete` (Req 3.6), otherwise runs `matchAnswer`, increments `turnCount`, advances `currentRoom`/`solvedRooms`/`complete` on match, and returns the outcome so the route layer can drive the agent turn.

### ScriptedProvider (the key design addition)

```typescript
type RoomId = 1 | 2 | 3;
type AgentId = 'Game_Master' | 'Ghost' | 'Puzzle_Checker';
type Outcome = 'start' | 'correct' | 'incorrect' | 'final';

interface ScriptKey {
  room: RoomId;
  agent: AgentId;
  outcome: Outcome;
}

/**
 * A ChatProvider backed by a fixed lookup table keyed by (room, agent, outcome)
 * instead of a consumable FIFO queue. Unlike @coven/coven's MockProvider, a key
 * can be requested any number of times and always returns its scripted text,
 * so unlimited wrong-answer attempts (Req 2.4) never exhaust the script.
 */
class ScriptedProvider implements ChatProvider {
  constructor(private readonly script: Map<string, string>) {}

  /** systemPrompt carries the agent's role; messages[last] carries an encoded ScriptKey. */
  async chat(systemPrompt: string, messages: Message[]): Promise<string> {
    const key = decodeScriptKey(messages);
    const text = this.script.get(encodeKey(key));
    if (text === undefined) {
      throw new Error(`ScriptedProvider has no entry for ${encodeKey(key)}`);
    }
    return text;
  }
}

function encodeKey(k: ScriptKey): string {
  return `${k.room}:${k.agent}:${k.outcome}`;
}
```

The turn orchestrator (`turn.ts`) is responsible for calling each agent with a message whose content encodes the `ScriptKey` for that step (room, agent name, and whether the just-submitted answer was correct/incorrect/the room-1 start/the room-3 final escape). Because `ChatProvider.chat` only receives `(systemPrompt, messages)` per the existing `@coven/coven` interface, the key is carried as the content of the single user message passed to `agent.respond()` — the same mechanism `Coven.vote()` already uses to pass a proposal string. This keeps `ScriptedProvider` compatible with the unmodified `Agent`/`Coven` classes; no changes to `@coven/coven` are needed.

The script table is built once from a flat list covering all `3 rooms × 3 agents × relevant outcomes` combinations (Room 1 has no "final" outcome, Room 3's correct-answer outcome is "final" instead of "correct" triggering the escape narration per Req 3.5), so every reachable key has a defined entry — this directly satisfies Requirement 7.3 ("scripted narration, hint, and Vote text for every Room and Turn outcome").

### Provider selection and LLM fallback

`provider-select.ts` mirrors `llm-provider.ts` from haunted-house:

```typescript
function initializeGameProvider(): ChatProvider {
  if (process.env.LLM_API_KEY) {
    try { return new LLMProvider(); } catch { /* fall through */ }
  }
  return new ScriptedProvider(buildScript());
}
```

Per-call fallback (Req 7.4) wraps each agent invocation in the turn orchestrator:

```typescript
async function respondWithFallback(agent: Agent, key: ScriptKey, messages: Message[]): Promise<string> {
  try {
    return await agent.respond(messages);
  } catch {
    emitEvent({ type: 'agent-message', payload: { agentId: agent.name, content: lookupScript(key) } });
    emitEvent({ type: 'error', payload: { agentId: agent.name, message: 'LLM call failed; used scripted fallback' } });
    return lookupScript(key);
  }
}
```

This only applies when the real `LLMProvider` is active; when `ScriptedProvider` is already selected, its own lookup never throws for a known key, so no fallback path is exercised. Regardless of which provider is active or what text comes back, `turn.ts` always derives the Puzzle_Checker's reported Vote from `matched` (the Riddle_Matcher's pure boolean), never from parsing agent text — directly satisfying Requirement 7.6.

### Turn orchestration

```typescript
async function runTurn(answer: string): Promise<{ events: CovenEvent[]; snapshot: GameStateSnapshot }> {
  const roomBefore = gameState.snapshot().currentRoom; // room the answer was submitted in
  const { matched, snapshot } = gameState.submitAnswer(answer); // may throw EmptyAnswerError / GameCompleteError
  // Completion comes from snapshot.complete (Req 3.5), never from comparing currentRoom to 3.
  const outcome: Outcome = matched
    ? (snapshot.complete ? 'final' : 'correct')
    : 'incorrect';

  const events: CovenEvent[] = [];
  events.push(await stepAgent(gameMasterAgent, { room: roomBefore, agent: 'Game_Master', outcome }));
  events.push(await stepPuzzleChecker(matched, roomBefore)); // vote-cast + vote-result, decision = matched
  if (!snapshot.complete) {
    events.push(await stepAgent(ghostAgent, { room: snapshot.currentRoom, agent: 'Ghost', outcome: 'start' }));
  }
  lastTurnLog.set(events); // answer turns only; /game/start never writes here (Req 6)
  return { events, snapshot };
}
```

Each `stepAgent` call emits an `agent-message` event (and the Puzzle_Checker step emits `vote-cast`/`vote-result` built from `matched`, not from any agent text), broadcast over SSE as it happens, matching the `sseManager.broadcast` pattern from haunted-house's `exorcise.ts`.

## Data Models

```typescript
// Shared with client via JSON over REST/SSE
interface GameStateSnapshot {
  currentRoom: 1 | 2 | 3;
  turnCount: number;
  solvedRooms: [boolean, boolean, boolean];
  complete: boolean;
}

interface AnswerResponse {
  matched: boolean;
  vote: 'approve' | 'reject';
  snapshot: GameStateSnapshot;
}

// Reused from @coven/coven: CovenEvent (agent-thinking, agent-message, vote-cast, vote-result, error)
```

## API / Endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/game/start` | Resets `GameState`, narrates Room 1 (Req 1.2–1.3), returns snapshot. The narration is not stored for replay |
| POST | `/game/answer` | Body `{ answer: string }`; runs `runTurn`; 400 on empty-after-trim (Req 2.5); 409 once complete (Req 3.6) |
| GET | `/game/events` | SSE stream of `CovenEvent`s for the current turn (Req 5.1–5.2) |
| GET | `/game/replay` | Returns the most recently stored answer turn's event array in order (Req 6.1). Only answer turns are stored, so it returns 404 before the first answer, even after `/game/start` (feeds Req 6.2 client-side disable) |

Server listens on port 3002 (Req 1.4), reusing the SSE header middleware and `SseManager` pattern from haunted-house.

## Error Handling

- Empty-after-trim answer → `400 { error: 'Answer cannot be empty' }`, `GameState` untouched (Req 2.5).
- Answer submitted after completion → `409 { error: 'The game is already complete' }` (Req 3.6).
- Unknown `ScriptedProvider` key (should be unreachable given full table coverage) → thrown error caught at the route level → `500`, logged; this indicates a script-table gap, not a player-facing condition.
- LLM call failure while `LLMProvider` is active → caught per agent step, scripted fallback text substituted, an `error`-type `Agent_Event` emitted describing the fallback (Req 7.4), turn proceeds normally.
- SSE client disconnect → removed from `SseManager` registry; no effect on game state (the turn already ran server-side before broadcasting).
- Unexpected SSE connection close on the client → client displays a connection-lost message (Req 5.5), independent of server state.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Riddle matching ignores case and surrounding whitespace

For any accepted answer string and any way of changing its letter case or adding leading/trailing whitespace, `matchAnswer` returns true for the modified string against the room's accepted answers.

**Validates: Requirements 2.1**

### Property 2: Room advances if and only if the answer matches

For any `GameState` and any submitted answer, the room index after `submitAnswer` is one greater than before if and only if `matchAnswer` returns true for that answer against the current room's accepted answers; otherwise the room index is unchanged.

**Validates: Requirements 2.2, 2.3**

### Property 3: Unlimited wrong answers never advance or exhaust the game

For any sequence of answers that never match the current room's accepted answers, repeatedly submitting them keeps the current room unchanged and never causes the server to reject submissions for a reason other than emptiness or game completion.

**Validates: Requirements 2.4**

### Property 4: Every valid submission increases the turn count by exactly one

For any `GameState` that is not yet complete and any non-empty-after-trim answer, submitting it increases the turn count by exactly one, regardless of whether the answer matches.

**Validates: Requirements 2.6**

### Property 5: Puzzle_Checker's vote always tracks the Riddle_Matcher result

For any room, any submitted answer, and any text an agent or LLM returns for that turn, the Vote reported to the player is "approve" if and only if `matchAnswer` returned true for that answer, independent of the agent's or LLM's own output text.

**Validates: Requirements 3.1, 7.6**

### Property 6: Ghost hint and agent-event count follow completion state

For any turn outcome, the set of agent steps performed (and events emitted) during that turn is exactly `{Game_Master, Puzzle_Checker}` when the turn completes the game, and exactly `{Game_Master, Puzzle_Checker, Ghost}` when it does not.

**Validates: Requirements 3.4, 5.1**

### Property 7: Completed game rejects all further submissions unchanged

For any `GameState` that has reached `complete = true` and any answer string (matching or not, empty or not), submitting it is rejected with an error and leaves the snapshot (room index, turn count, solved rooms) unchanged.

**Validates: Requirements 3.6**

### Property 8: Room tracker rendering reflects game state

For any valid current room number (1, 2, or 3) and any combination of solved-room booleans, rendering the Room_Tracker with that state shows the given current room number out of three and marks exactly the solved rooms as solved.

**Validates: Requirements 4.1, 4.2**

### Property 9: Séance Log entries contain the agent name and event content

For any `Agent_Event` of type `agent-message`, `vote-cast`, or `vote-result`, the rendered Séance_Log entry's text includes the event's agent name and its content/vote/decision value.

**Validates: Requirements 5.3**

### Property 10: Replay preserves the original event order

For any array of `Agent_Event`s recorded for the most recently completed turn, activating Replay displays them in the Séance_Log in the same order they were recorded, with no entries added, removed, or reordered.

**Validates: Requirements 6.1**

### Property 11: ScriptedProvider never exhausts and covers every reachable key

For any room, agent, and reachable turn outcome, and for any number of repeated requests for that same `(room, agent, outcome)` key, `ScriptedProvider.chat` returns a defined, non-empty scripted string every time rather than throwing a queue-exhaustion error.

**Validates: Requirements 7.3**

### Property 12: LLM failure falls back to the scripted response and is reported

For any agent step where the active `LLMProvider` call throws, the turn orchestrator substitutes that step's scripted response text, the turn proceeds as if that text had been returned normally, and an `error`-type `Agent_Event` describing the fallback is emitted for that step.

**Validates: Requirements 7.4**

## Testing Strategy

**Unit tests** (Vitest, mirroring haunted-house's per-module `__tests__` layout):
- `riddle-matcher.test.ts`: exact match, case difference, whitespace, wrong answer (Req 8.1).
- `game-state.test.ts`: initial state, advance on correct, no advance on wrong, unlimited attempts, completion after Room 3 (Req 8.2).
- Optional route-level example tests (supertest) for `/game/start`, `/game/answer` (empty-answer 400, post-completion 409), and `/game/replay` (404 before the first answer).
- Component tests are not part of this plan.

**Property tests** (fast-check, ≥100 iterations each, tagged `Feature: the-haunting, Property N: ...`):
- Properties 1–7 and 11–12 run against the pure/orchestration modules (`riddle-matcher.ts`, `game-state.ts`, `turn.ts`, `scripted-provider.ts`) with no network calls, using generated room/answer/outcome combinations.
- Properties 8–10 would run against the client rendering functions with generated state and event-array props; they are optional and need no component test setup beyond that.

Both layers are complementary: unit tests pin down the three fixed rooms' concrete content and specific error-response shapes; property tests cover the full space of answer strings, whitespace/case variations, event sequences, and repeated-key requests that unit examples alone would under-sample.
