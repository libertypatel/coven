# Design Document

## Overview

The Coven core framework is a TypeScript library that orchestrates multi-agent AI workflows. It provides four cooperating subsystems: an **Agent** that wraps an LLM call with a role-scoped system prompt, an **LLM Provider** that routes requests to any OpenAI-compatible API, a **Coven** coordinator that runs agents in round-robin turns and handles majority-vote decisions, and an **Event system** that records every step as an immutable typed event and fan-outs live notifications to subscribers.

The framework lives exclusively in `packages/coven` with no UI code. Two placeholder apps (`apps/haunted-house`, `apps/haunting`) depend on it via npm workspaces. All LLM credentials are injected through environment variables; nothing is hardcoded.

The design keeps every module small and self-contained to meet the December 4 hackathon deadline while remaining easy to test without network access.

---

## Architecture

```mermaid
graph TD
    subgraph packages/coven
        A[Agent] -->|calls| P[LLMProvider]
        M[MockProvider] -.->|same interface| P
        C[Coven] -->|holds list of| A
        C -->|reads/writes| SM[SharedMemory]
        C -->|emits to| EE[EventEmitter]
        EE -->|stores in| EL[EventLog]
        EE -->|fan-out to| CB[Subscriber callbacks]
    end

    P -->|HTTPS| LLM[(OpenAI-compatible API)]
```

**Key design decisions:**

- `Coven` owns both the `EventEmitter` and the `EventLog`. The emitter's internal emit function appends to the log *before* notifying external subscribers, ensuring `getLog()` always reflects the current state.
- `LLMProvider` and `MockProvider` share one TypeScript interface (`ChatProvider`). `Agent` depends on `ChatProvider`, not on a concrete class, so tests can inject `MockProvider` without any mocking framework.
- `SharedMemory` is a plain mutable array internal to `Coven`. Agents receive a copy of the array reference at the moment `respond()` is called; they cannot mutate the Coven's internal list.

---

## Components and Interfaces

### ChatProvider interface

```ts
interface ChatProvider {
  chat(systemPrompt: string, messages: Message[]): Promise<string>;
}
```

Both `LLMProvider` and `MockProvider` implement this interface. `Agent` stores a `ChatProvider`, not a concrete implementation.

### Agent

```ts
class Agent {
  constructor(name: string, role: string, provider: ChatProvider) {}
  async respond(messages: Message[]): Promise<string> {}
}
```

- Validates `name` (1–256 chars) and `role` (1–2048 chars) in the constructor and throws if violated.
- `respond()` throws immediately if `messages` is empty.
- Calls `provider.chat(this.role, messages)` and returns the result string verbatim. Any provider error propagates without wrapping.

### LLMProvider

```ts
class LLMProvider implements ChatProvider {
  constructor() {} // reads env vars; throws ConfigError if any are missing
  async chat(systemPrompt: string, messages: Message[]): Promise<string> {}
}
```

- Reads `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` in the constructor. Throws `ConfigError` listing which variable is absent.
- Sends a POST to `${LLM_BASE_URL}/chat/completions` using the `openai` npm package with a 30-second `timeout` option.
- Returns `response.choices[0].message.content`.
- Throws an `ApiError` with status code and body on HTTP 4xx/5xx; throws a `NetworkError` on timeout or connection failure.

### MockProvider

```ts
class MockProvider implements ChatProvider {
  constructor(responses: string[]) {}
  async chat(systemPrompt: string, messages: Message[]): Promise<string> {}
}
```

- Stores `responses` as a queue. Each `chat()` call shifts one response off the front and returns it.
- Throws `QueueExhaustedError` if `chat()` is called when the queue is empty.
- Never makes network calls.

### Coven

```ts
class Coven {
  constructor(agents: Agent[], task: string) {}
  async run(turns: number): Promise<Message[]> {}
  async vote(proposal: string): Promise<VoteResult> {}
  getLog(): CovenEvent[] {}
  on(eventType: EventType | '*', callback: EventCallback): void {}
  off(eventType: EventType | '*', callback: EventCallback): void {}
}
```

- Throws if `agents` is empty or `turns` < 1 / non-integer.
- `run()` loops `turns` times, iterating agents in registration order. Each turn: emit `agent-thinking`, call `agent.respond(sharedMemory)`, emit `agent-message`, append response to `sharedMemory`. On error: emit `error` event and re-throw.
- `vote()` throws immediately if `proposal` is null, undefined, or empty. Otherwise iterates agents, calls `respond()` with a message containing the proposal text. Parses "approve" (case-insensitive substring match); any other response or thrown error counts as reject. Emits `vote-cast` per agent and `vote-result` at the end.
- `on()` stores `(eventType, callback)` pairs in a `Map<string, Set<callback>>`. Adding the same pair again is a no-op (Set deduplicates).
- `off()` deletes the callback from the matching Set; no-ops if not registered.

### EventEmitter (internal to Coven)

```ts
type EventCallback = (event: CovenEvent) => void;
```

Internal `_emit(event)` method:
1. Appends event to `EventLog`.
2. Invokes typed callbacks (matching `event.type`) in insertion order.
3. Invokes catch-all (`'*'`) callbacks in insertion order.
4. If a callback throws, catches the error, emits a new `error` event (without recursing into the failing callback's registration), and continues.

---

## Data Models

### Message

```ts
interface Message {
  role: string;   // agent name, 'user', 'system', etc.
  content: string;
}
```

### CovenEvent (discriminated union)

```ts
type EventType =
  | 'agent-thinking'
  | 'agent-message'
  | 'vote-cast'
  | 'vote-result'
  | 'error';

interface BaseEvent {
  type: EventType;
  timestamp: string;   // ISO 8601
  payload: BasePayload;
}

interface BasePayload {
  agentId: string;
}

interface AgentThinkingEvent extends BaseEvent {
  type: 'agent-thinking';
  payload: BasePayload;
}

interface AgentMessageEvent extends BaseEvent {
  type: 'agent-message';
  payload: BasePayload & { content: string };
}

interface VoteCastEvent extends BaseEvent {
  type: 'vote-cast';
  payload: BasePayload & { vote: 'approve' | 'reject' };
}

interface VoteResultEvent extends BaseEvent {
  type: 'vote-result';
  payload: BasePayload & { decision: 'approved' | 'rejected'; votes: Vote[] };
}

interface ErrorEvent extends BaseEvent {
  type: 'error';
  payload: BasePayload & { message: string };
}

type CovenEvent =
  | AgentThinkingEvent
  | AgentMessageEvent
  | VoteCastEvent
  | VoteResultEvent
  | ErrorEvent;
```

### Vote

```ts
interface Vote {
  agentId: string;
  decision: 'approve' | 'reject';
}
```

### VoteResult

```ts
interface VoteResult {
  decision: 'approved' | 'rejected';
  votes: Vote[];
}
```

### Module layout for `packages/coven/src`

```
src/
  types.ts          # Message, CovenEvent, Vote, VoteResult, ChatProvider interface
  agent.ts          # Agent class
  llm-provider.ts   # LLMProvider class
  mock-provider.ts  # MockProvider class
  event-log.ts      # EventLog class (append + immutable getAll)
  event-emitter.ts  # Internal EventEmitter logic
  coven.ts          # Coven class (wires everything together)
  errors.ts         # ConfigError, ApiError, NetworkError, QueueExhaustedError
  index.ts          # Public re-exports
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Agent respond round-trip

*For any* agent with a valid name and role, and any non-empty list of messages, calling `respond(messages)` returns the exact string the provider returned.

**Validates: Requirements 1.3, 1.4**

### Property 2: Empty messages rejection

*For any* agent, calling `respond([])` always throws an error and never calls the provider.

**Validates: Requirements 1.6**

### Property 3: MockProvider queue order

*For any* ordered list of scripted response strings, calling `chat()` once per string returns the responses in the same order they were registered.

**Validates: Requirements 2.7**

### Property 4: MockProvider exhaustion

*For any* MockProvider initialised with N scripted responses, calling `chat()` exactly N+1 times always throws `QueueExhaustedError` on the (N+1)th call.

**Validates: Requirements 2.8**

### Property 5: Coven run round-robin accumulation

*For any* non-empty list of agents (each backed by a MockProvider) and a positive integer turn count T, after `run(T)` completes the SharedMemory list has exactly `(number-of-agents × T)` entries appended in agent registration order, repeating for each turn.

**Validates: Requirements 3.2, 3.3, 3.4, 3.5**

### Property 6: Vote majority decision

*For any* list of agents whose scripted responses produce a known approve/reject split, `vote()` returns `approved` if and only if strictly more than half the votes are approve; otherwise it returns `rejected`.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4**

### Property 7: Vote agent-failure counts as reject

*For any* vote where one or more agents throw during `respond()`, each throwing agent's vote is counted as reject and the remaining agents still cast their votes normally.

**Validates: Requirements 4.8**

### Property 8: EventLog immutability

*For any* sequence of events emitted during a `run()` or `vote()`, the array returned by `getLog()` is a new array instance and each element is a deep copy: mutating the returned array or any of its elements does not alter the internal log, and a subsequent call to `getLog()` returns the original values.

**Validates: Requirements 5.3, 5.4, 5.5**

### Property 9: EventLog emission order matches execution order

*For any* `run(T)` call, the events in `getLog()` appear in the order: `agent-thinking`, `agent-message` per agent per turn, with no events interleaved out of that sequence.

**Validates: Requirements 5.1, 5.3**

### Property 10: Subscriber deduplication

*For any* `(eventType, callback)` pair registered multiple times via `on()`, that callback is invoked exactly once per matching event emission.

**Validates: Requirements 6.1**

### Property 11: Callback error isolation

*For any* set of registered callbacks where one callback throws, all remaining callbacks still receive the event, and an `error` event is emitted for the throwing callback.

**Validates: Requirements 6.5**

---

## Error Handling

| Scenario | Error class | Thrown by | Caller behavior |
|---|---|---|---|
| Missing env var | `ConfigError` | `LLMProvider` constructor | Fail fast at startup |
| HTTP 4xx/5xx from API | `ApiError` (status + body) | `LLMProvider.chat` | `Agent.respond` propagates to `Coven` |
| Network timeout (>30 s) | `NetworkError` | `LLMProvider.chat` | Same propagation path |
| Empty messages list | `Error` | `Agent.respond` | Caller must pass ≥1 message |
| Invalid turn count | `Error` | `Coven.run` | Caller must pass positive integer |
| Empty/null proposal | `Error` | `Coven.vote` | Caller must pass non-empty string |
| MockProvider queue empty | `QueueExhaustedError` | `MockProvider.chat` | Tests must register enough responses |
| Subscriber callback throws | (caught internally) | `EventEmitter._emit` | Error event emitted; other callbacks continue |

Errors from agents during `run()` propagate to the `run()` caller after emitting an `error` event. Errors from agents during `vote()` are caught, counted as reject, and do not propagate.

---

## Testing Strategy

### Tooling

- **Vitest** for all unit and property-based tests.
- **fast-check** for property-based tests (already in the steering file's tech stack).
- `MockProvider` replaces `LLMProvider` in every unit test, so no network calls are made.

### Unit tests (example-based)

Each module gets a dedicated test file under `packages/coven/src/__tests__/`:

| Test file | Coverage |
|---|---|
| `agent.test.ts` | Successful respond, provider error propagation, empty messages rejection, correct system prompt forwarded |
| `llm-provider.test.ts` | Missing env var throws `ConfigError`, successful response parsing, 4xx/5xx `ApiError`, network timeout `NetworkError` |
| `mock-provider.test.ts` | Responses returned in order, `QueueExhaustedError` on exhaustion |
| `coven-run.test.ts` | Round-robin order, SharedMemory accumulation, invalid turn count, agent error propagation |
| `coven-vote.test.ts` | Approve majority, reject majority, tie (reject), null/empty proposal guard, agent failure counts as reject |
| `event-log.test.ts` | Emission order, array immutability, element deep-copy immutability, correct event types |
| `event-emitter.test.ts` | Typed subscription, catch-all subscription, unsubscribe no-op, deduplication, callback error isolation |

### Property-based tests

Property tests live alongside unit tests and are tagged with a comment in the format:

```
// Feature: coven-core-framework, Property N: <property_text>
```

Each property test uses `fast-check` and runs a minimum of 100 iterations (fc default).

| Property | Generator strategy |
|---|---|
| P1 – Agent respond round-trip | `fc.array(fc.record({role: fc.string(), content: fc.string()}), {minLength: 1})` for messages; `MockProvider` returns a generated string |
| P2 – Empty messages rejection | Fixed empty array; assert throws |
| P3 – MockProvider queue order | `fc.array(fc.string(), {minLength: 1})` for response list |
| P4 – MockProvider exhaustion | `fc.array(fc.string())` for N responses; call N+1 times |
| P5 – Coven run round-robin accumulation | `fc.integer({min:1, max:3})` agents, `fc.integer({min:1, max:5})` turns |
| P6 – Vote majority decision | `fc.array(fc.boolean(), {minLength:1})` for approve/reject per agent |
| P7 – Vote agent-failure counts as reject | Mix of throwing and succeeding providers |
| P8 – EventLog immutability | Arbitrary `run()` or `vote()` sequence; mutate returned array and elements |
| P9 – EventLog emission order | Arbitrary turn count; assert interleaving pattern |
| P10 – Subscriber deduplication | Register same callback 1–5 times; count invocations |
| P11 – Callback error isolation | Mix of throwing and non-throwing callbacks; count completions |

### Integration / smoke tests

Not required for the core framework package. The apps (`haunted-house`, `haunting`) will add end-to-end tests that exercise real LLM calls against a local stub server.
