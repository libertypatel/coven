# Implementation Plan: Coven Core Framework

## Overview

Build the `packages/coven` TypeScript library in layers: workspace scaffolding first, then shared types and errors, then each module (Agent, LLMProvider, MockProvider, EventLog, EventEmitter, Coven), and finally unit and property-based tests. Each layer wires into the previous one so there is no orphaned code.

## Tasks

- [ ] 1. Scaffold the npm workspaces repo
  - Create root `package.json` declaring workspaces: `["packages/coven", "apps/haunted-house", "apps/haunting"]`
  - Create root `tsconfig.json` with `strict: true` and a `paths` entry mapping `@coven/coven` to `packages/coven/src/index.ts`
  - Create `packages/coven/package.json` with `name: "@coven/coven"`, a `main` entry pointing to `src/index.ts`, and `vitest` + `fast-check` + `openai` as dev/dependencies
  - Create `apps/haunted-house/package.json` and `apps/haunting/package.json`, each with `name`, `version`, and `@coven/coven` in `dependencies`
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

- [ ] 2. Define shared types and error classes
  - [ ] 2.1 Create `packages/coven/src/types.ts`
    - Write `Message`, `Vote`, `VoteResult` interfaces
    - Write the `CovenEvent` discriminated union (`AgentThinkingEvent`, `AgentMessageEvent`, `VoteCastEvent`, `VoteResultEvent`, `ErrorEvent`) with `type`, `timestamp`, and `payload` fields
    - Write the `ChatProvider` interface with `chat(systemPrompt, messages): Promise<string>`
    - Write `EventType` and `EventCallback` type aliases
    - _Requirements: 1.3, 2.2, 4.4, 5.1, 5.2_
  - [ ] 2.2 Create `packages/coven/src/errors.ts`
    - Write `ConfigError`, `ApiError` (stores status + body), `NetworkError`, and `QueueExhaustedError` as named `Error` subclasses
    - _Requirements: 2.4, 2.5, 2.6, 2.8_

- [ ] 3. Implement Agent
  - [ ] 3.1 Create `packages/coven/src/agent.ts`
    - Implement `Agent` constructor validating `name` (1–256 chars) and `role` (1–2048 chars)
    - Implement `respond(messages)`: throw if `messages` is empty; call `provider.chat(this.role, messages)`; return result verbatim; propagate any provider error without wrapping
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_
  - [ ]* 3.2 Write property tests for Agent (`packages/coven/src/__tests__/agent.test.ts`)
    - **Property 1: Agent respond round-trip** — for any non-empty messages array, `respond()` returns exactly what the provider returned
    - **Validates: Requirements 1.3, 1.4**
    - **Property 2: Empty messages rejection** — `respond([])` always throws and never calls the provider
    - **Validates: Requirements 1.6**
  - [ ]* 3.3 Write unit tests for Agent (same file)
    - Successful response generation, LLM_Provider error propagation (same error object), correct system prompt forwarded to provider
    - _Requirements: 7.1_

- [ ] 4. Implement LLMProvider and MockProvider
  - [ ] 4.1 Create `packages/coven/src/llm-provider.ts`
    - Implement `LLMProvider` constructor reading `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`; throw `ConfigError` naming any absent variable
    - Implement `chat()`: POST to `${LLM_BASE_URL}/chat/completions` via the `openai` package with a 30-second timeout; return `choices[0].message.content`; throw `ApiError` on 4xx/5xx; throw `NetworkError` on timeout or connection failure
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_
  - [ ]* 4.2 Write unit tests for LLMProvider (`packages/coven/src/__tests__/llm-provider.test.ts`)
    - Missing env var throws `ConfigError` before any network call; successful response parsing; `ApiError` on 4xx/5xx; `NetworkError` on timeout
    - _Requirements: 7.2_
  - [ ] 4.3 Create `packages/coven/src/mock-provider.ts`
    - Implement `MockProvider` storing responses as a queue; each `chat()` call shifts and returns the front item; throw `QueueExhaustedError` when queue is empty; never make network calls
    - _Requirements: 2.7, 2.8_
  - [ ]* 4.4 Write property tests for MockProvider (`packages/coven/src/__tests__/mock-provider.test.ts`)
    - **Property 3: MockProvider queue order** — responses returned in registration order
    - **Validates: Requirements 2.7**
    - **Property 4: MockProvider exhaustion** — calling `chat()` N+1 times on a provider with N responses always throws `QueueExhaustedError` on call N+1
    - **Validates: Requirements 2.8**
  - [ ]* 4.5 Write unit tests for MockProvider (same file)
    - Scripted response delivery in order, `QueueExhaustedError` on exhaustion
    - _Requirements: 7.3_

- [ ] 5. Implement EventLog and EventEmitter
  - [ ] 5.1 Create `packages/coven/src/event-log.ts`
    - Implement `EventLog` with an internal `CovenEvent[]` array
    - `append(event)` stores a deep copy of the event
    - `getAll()` returns a new array of deep-copied events
    - _Requirements: 5.3, 5.4, 5.5_
  - [ ]* 5.2 Write property tests for EventLog (`packages/coven/src/__tests__/event-log.test.ts`)
    - **Property 8: EventLog immutability** — mutating the returned array or any element does not alter the internal log; a subsequent `getLog()` returns original values
    - **Validates: Requirements 5.3, 5.4, 5.5**
  - [ ]* 5.3 Write unit tests for EventLog (same file)
    - Emission order, array immutability, element deep-copy immutability, correct event types
    - _Requirements: 7.6_
  - [ ] 5.4 Create `packages/coven/src/event-emitter.ts`
    - Implement `_emit(event)`: append to `EventLog`, invoke typed callbacks in insertion order, then catch-all callbacks in insertion order
    - On callback throw: catch error, emit a new `error` event (skipping the failing callback's own registration), continue remaining callbacks
    - Implement `on(eventType, callback)`: store in `Map<string, Set<callback>>`; duplicate `(type, callback)` pairs are no-ops
    - Implement `off(eventType, callback)`: remove from set; no-op if not registered
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_
  - [ ]* 5.5 Write property tests for EventEmitter (`packages/coven/src/__tests__/event-emitter.test.ts`)
    - **Property 10: Subscriber deduplication** — registering same `(eventType, callback)` pair multiple times results in exactly one invocation per emission
    - **Validates: Requirements 6.1**
    - **Property 11: Callback error isolation** — when one callback throws, all remaining callbacks still receive the event and an `error` event is emitted
    - **Validates: Requirements 6.5**
  - [ ]* 5.6 Write unit tests for EventEmitter (same file)
    - Typed subscription, catch-all subscription, unsubscribe, callback error isolation
    - _Requirements: 7.7_

- [ ] 6. Checkpoint — verify types, errors, Agent, providers, EventLog, and EventEmitter compile and their tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 7. Implement Coven
  - [ ] 7.1 Create `packages/coven/src/coven.ts` — constructor and `run()`
    - Throw if `agents` is empty
    - Throw if `turns` < 1 or non-integer
    - `run(turns)`: loop `turns` times; for each agent in registration order: emit `agent-thinking`, call `agent.respond(sharedMemory)`, emit `agent-message`, append response to `sharedMemory`; on agent error: emit `error` event and re-throw; return final `sharedMemory`
    - Wire in `EventEmitter` and `EventLog` constructed in the same `Coven` instance
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 5.1, 5.2, 5.6_
  - [ ]* 7.2 Write property tests for `run()` (`packages/coven/src/__tests__/coven-run.test.ts`)
    - **Property 5: Coven run round-robin accumulation** — for any agent count and turn count T, `sharedMemory` has exactly `agents.length × T` entries in agent-registration order
    - **Validates: Requirements 3.2, 3.3, 3.4, 3.5**
    - **Property 9: EventLog emission order** — events appear as `agent-thinking`, `agent-message` pairs per agent per turn with no interleaving
    - **Validates: Requirements 5.1, 5.3**
  - [ ]* 7.3 Write unit tests for `run()` (same file)
    - Round-robin order, SharedMemory accumulation, invalid turn count error, agent error propagation
    - _Requirements: 7.4_
  - [ ] 7.4 Add `vote()` to `packages/coven/src/coven.ts`
    - Throw immediately if `proposal` is null, undefined, or empty without calling any agent
    - For each agent: call `respond()` with the proposal; parse response for "approve" (case-insensitive substring); a thrown error counts as reject; emit `vote-cast` per agent
    - Determine `VoteResult`: approved if strictly more than half votes are approve; emit `vote-result`; return `VoteResult`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8_
  - [ ]* 7.5 Write property tests for `vote()` (`packages/coven/src/__tests__/coven-vote.test.ts`)
    - **Property 6: Vote majority decision** — for any approve/reject split, `vote()` returns `approved` iff strictly more than half are approve
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4**
    - **Property 7: Vote agent-failure counts as reject** — agents that throw during `respond()` are counted as reject and remaining agents still vote
    - **Validates: Requirements 4.8**
  - [ ]* 7.6 Write unit tests for `vote()` (same file)
    - Approve majority, reject majority, tied vote (reject), null/empty proposal guard, agent failure counts as reject
    - _Requirements: 7.5_
  - [ ] 7.7 Add `on()`, `off()`, and `getLog()` to `packages/coven/src/coven.ts`
    - Delegate `on()` and `off()` to the internal `EventEmitter`
    - `getLog()` delegates to `EventLog.getAll()`
    - _Requirements: 5.4, 5.6, 6.1, 6.2, 6.3, 6.4_

- [ ] 8. Create public entry point
  - Create `packages/coven/src/index.ts` re-exporting `Agent`, `LLMProvider`, `MockProvider`, `Coven`, all types from `types.ts`, and all error classes from `errors.ts`
  - _Requirements: 8.2_

- [ ] 9. Final checkpoint — all tests pass and package is ready
  - Run `vitest --run` inside `packages/coven` and confirm all tests pass. Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Property tests use `fast-check` and run a minimum of 100 iterations (Vitest + fast-check default)
- Unit tests use `MockProvider` exclusively — no network calls in any test
- Checkpoints at tasks 6 and 9 keep the build in a known-good state before wiring later layers
- The `openai` npm package handles HTTP and timeout; `LLMProvider` wraps its error types into `ApiError` / `NetworkError`

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2.1", "2.2"] },
    { "id": 1, "tasks": ["3.1", "4.1", "4.3", "5.1", "5.4"] },
    { "id": 2, "tasks": ["3.2", "3.3", "4.2", "4.4", "4.5", "5.2", "5.3", "5.5", "5.6"] },
    { "id": 3, "tasks": ["7.1"] },
    { "id": 4, "tasks": ["7.2", "7.3", "7.4"] },
    { "id": 5, "tasks": ["7.5", "7.6", "7.7"] },
    { "id": 6, "tasks": ["8"] }
  ]
}
```
