# Implementation Plan: The Haunting

## Overview

Implement `apps/haunting` in TypeScript, mirroring `apps/haunted-house`. Build the pure game logic first (with the required unit tests), then the agent turn orchestration with the non-exhausting `ScriptedProvider`, then the Express/SSE server, then the React client. Property-based tests are optional.

## Tasks

- [x] 1. Core game logic
  - [x] 1.1 Scaffold `apps/haunting` and implement rooms, matcher, and game state
    - Create `package.json` (Vitest, fast-check, Express, React/Vite client), tsconfig, and workspace wiring to `@coven/coven`
    - Add `server/src/lib/rooms.ts` with the three fixed rooms
    - Add `server/src/lib/riddle-matcher.ts` (`matchAnswer`) and `server/src/lib/game-state.ts` (`GameState`, `EmptyAnswerError`, `GameCompleteError`)
    - _Requirements: 1.1, 1.2, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.5, 3.6, 8.3_

  - [x] 1.2 Write unit tests for Riddle_Matcher and Game_State
    - `riddle-matcher.test.ts`: exact match, different case, surrounding whitespace, wrong answer
    - `game-state.test.ts`: initial state, advance on correct, no advance on wrong, unlimited attempts, completion after Room 3
    - _Requirements: 8.1, 8.2, 8.3_

  - [x]* 1.3 Write property test for riddle matching
    - **Property 1: Riddle matching ignores case and surrounding whitespace**
    - **Validates: Requirements 2.1**

  - [x]* 1.4 Write property test for room advancement
    - **Property 2: Room advances if and only if the answer matches**
    - **Validates: Requirements 2.2, 2.3**

- [x] 2. Agents and turn orchestration
  - [x] 2.1 Implement ScriptedProvider, provider selection, agents, and turn runner
    - `scripted-provider.ts`: keyed `(room, agent, outcome)` lookup table covering every reachable key, never exhausts
    - `provider-select.ts`: use LLM provider when `LLM_API_KEY` is set (reading `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`), otherwise `ScriptedProvider`
    - `agents.ts` and `turn.ts`: Game_Master, Ghost, Puzzle_Checker steps; Vote derived from the matcher result only; per-step scripted fallback with an `error` event; store last-turn events for replay (answer turns only, never the `/game/start` narration)
    - _Requirements: 3.1, 3.3, 3.4, 3.5, 5.1, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

  - [x]* 2.2 Write property test for vote tracking
    - **Property 5: Puzzle_Checker's vote always tracks the Riddle_Matcher result**
    - **Validates: Requirements 3.1, 7.6**

- [x] 3. Server routes and SSE
  - [x] 3.1 Implement the Express server on port 3002
    - `server/index.ts`, `server/src/lib/sse-manager.ts`, and `server/src/routes/game.ts` with `POST /game/start`, `POST /game/answer`, `GET /game/events`, `GET /game/replay`
    - 400 on empty answer, 409 once complete, 404 on replay before the first answer
    - Start narrates Room 1 and resets state; the start narration is not stored for replay
    - _Requirements: 1.3, 1.4, 2.5, 3.6, 5.1, 5.2, 6.1_

  - [x]* 3.2 Write route tests with supertest
    - `/game/answer`: 400 on empty answer, 409 once complete
    - `/game/replay`: 404 before the first answer (including right after `/game/start`)
    - _Requirements: 2.5, 3.6, 6.1_

- [x] 4. Client
  - [x] 4.1 Implement the React client
    - `api/game-server.ts`, `useGame`, `useGameEvents`, `useReplay`
    - `StoryView`, `RoomTracker`, `AnswerForm`, `SeanceLog` side panel, `ReplayControls`
    - Show the Vote, escape message on completion, connection-lost message on SSE close, Replay disabled before the first turn
    - _Requirements: 3.2, 4.1, 4.2, 4.3, 5.3, 5.4, 5.5, 6.1, 6.2_

- [x] 5. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for the MVP
- Route tests (3.2) are optional; component tests are not planned
- Unit tests for the Riddle_Matcher and Game_State (task 1.2) are required
- Properties 3, 4, 6 to 12 from the design are left out to keep the plan short

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4", "2.1"] },
    { "id": 2, "tasks": ["2.2", "3.1"] },
    { "id": 3, "tasks": ["3.2", "4.1"] }
  ]
}
```
