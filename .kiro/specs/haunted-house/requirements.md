# Requirements Document

## Introduction

The Haunted House app is a hackathon demo built on the Coven framework. It presents a small TypeScript project as a haunted mansion where logical bugs are ghosts. A React frontend renders each source file as a room on a grid; rooms with failing tests show a ghost icon. Clicking a ghost triggers an exorcism: an Express server orchestrates three Coven agents (Diagnoser, Fixer, Verifier) to identify, fix, and validate the bug. Agent events stream to the browser over SSE in real time, and completed exorcism logs can be replayed step by step. A MockProvider fallback ensures the demo runs without an API key.

## Glossary

- **Haunted_House**: The full application, comprising the Sample_Project, Scanner_Server, Mansion_Map, and Exorcism_Flow.
- **Sample_Project**: The small TypeScript project at `apps/haunted-house/sample-project/` that contains intentional bugs and a Vitest test suite.
- **Planted_Bug**: One of the three intentional logical errors seeded into Sample_Project source files.
- **Scanner_Server**: The Express HTTP server at `apps/haunted-house/server/` that analyzes Sample_Project files, runs tests, and orchestrates exorcisms.
- **Mansion_Map**: The React + Vite frontend at `apps/haunted-house/client/` that renders the grid of rooms.
- **Room**: The UI card representing a single Sample_Project source file.
- **Complexity_Score**: An integer derived by counting occurrences of the tokens `if`, `for`, `while`, `case`, `&&`, and `||` in a source file.
- **Ghost**: The visual indicator on a Room whose corresponding source file has at least one failing test.
- **Exorcism**: The server-side workflow that uses the Coven framework to diagnose, fix, and verify a bug in a single source file.
- **Diagnoser**: The Coven Agent responsible for reading a source file and describing the bug it contains.
- **Fixer**: The Coven Agent responsible for returning the full corrected content of a source file.
- **Verifier**: The Coven Agent whose vote is determined by whether the corrected file's tests pass.
- **Séance_Log**: The browser-side panel that displays Coven events as they stream in over SSE.
- **Replay_Log**: The persisted in-memory record of all Coven events from a completed exorcism, used for step-by-step replay.
- **SSE_Endpoint**: The `GET /exorcise/:filename/events` endpoint that streams Coven events as Server-Sent Events.
- **LLM_Provider**: The module from `packages/coven` that calls an OpenAI-compatible API, configured by environment variables.
- **Mock_Provider**: The `MockProvider` class from `packages/coven` used as a drop-in replacement for LLM_Provider when `LLM_API_KEY` is absent.
- **Coven_Framework**: The `packages/coven` library providing `Agent`, `Coven`, and `MockProvider`.
- **Temp_Copy**: A temporary file created by Scanner_Server to test a proposed fix before applying it permanently.

---

## Requirements

### Requirement 1: Sample Project

**User Story:** As a demo presenter, I want a small TypeScript project with pre-planted bugs and a matching test suite, so that the app always has ghosts to exorcise and the demo can be reset.

#### Acceptance Criteria

1. THE Sample_Project SHALL contain exactly six TypeScript source files, each implementing a distinct utility function, located at `apps/haunted-house/sample-project/src/`.
2. THE Sample_Project SHALL contain exactly three Planted_Bugs, each being a logical error (incorrect operator, wrong condition, or off-by-one) rather than a syntax error so the files compile successfully, with no more than one Planted_Bug per source file.
3. THE Sample_Project SHALL include a Vitest test suite at `apps/haunted-house/sample-project/src/__tests__/` containing exactly six test files, one per source file, with each test file containing at least one test case for the utility function in its corresponding source file.
4. WHEN Vitest is run against the unmodified Sample_Project, THE Sample_Project's test suite SHALL report exactly three failing test files, each corresponding to exactly one Planted_Bug source file, and three test files with all tests passing.
5. THE Sample_Project SHALL include a `reset.sh` script at `apps/haunted-house/sample-project/reset.sh` that restores all six source files to their original buggy state, so the demo can be re-run from scratch.
6. WHEN `reset.sh` is executed, the SHA-256 checksum of each restored source file SHALL match the SHA-256 checksum of that file's original buggy content.

---

### Requirement 2: File Analysis (Scanner)

**User Story:** As the Mansion_Map frontend, I want the server to analyze every source file and report its size and complexity, so that rooms can be rendered with accurate visual properties.

#### Acceptance Criteria

1. WHEN `GET /rooms` is called, THE Scanner_Server SHALL respond with a JSON array where each element represents one Sample_Project source file.
2. THE Scanner_Server SHALL compute a `lineCount` integer for each source file by counting the number of newline-delimited lines in that file, where a file containing no newline characters has a `lineCount` of 1, and an empty file has a `lineCount` of 0.
3. THE Scanner_Server SHALL compute a `complexityScore` integer for each source file by counting the total occurrences of the tokens `if`, `for`, `while`, `case`, `&&`, and `||` in that file's text content, where matching is case-sensitive and each token must appear as a complete word or operator (i.e., `if` does not match within `ifdef` or `notify`, but `&&` and `||` match wherever they appear as a two-character sequence).
4. THE Scanner_Server SHALL run the Sample_Project's Vitest suite with the `--reporter=json` flag and parse the JSON output to determine which test files report at least one failing test; IF the Vitest process produces output that cannot be parsed as valid JSON, THEN THE Scanner_Server SHALL respond to `GET /rooms` with HTTP 500 and an error message indicating a test output parse failure.
5. THE Scanner_Server SHALL map each failing test file to its corresponding source file by stripping the `.test.ts` suffix and matching the base name to a source file; IF no source file exists with that base name, THEN THE Scanner_Server SHALL ignore that test file and not affect any Room's `hasGhost` value.
6. WHEN the Vitest run completes, THE Scanner_Server SHALL set `hasGhost` to `true` for each Room whose corresponding test file contains at least one failing test, and `false` for all other Rooms.
7. WHEN `GET /rooms` is called, THE Scanner_Server SHALL return each Room object containing at minimum: `filename` (string), `lineCount` (integer), `complexityScore` (integer), and `hasGhost` (boolean).
8. IF the Vitest process fails to spawn or exits due to an OS-level or runtime error unrelated to test results, THEN THE Scanner_Server SHALL respond with HTTP 500 and an error message indicating a test runner failure.

---

### Requirement 3: Mansion Map (Frontend)

**User Story:** As a demo presenter, I want a visual grid of rooms where complexity and ghost status are immediately apparent, so that the audience can see which files are haunted at a glance.

#### Acceptance Criteria

1. WHEN the Mansion_Map page loads, THE Mansion_Map SHALL fetch the room list from `GET /rooms` on Scanner_Server and render one Room card per source file in a grid layout with a minimum of 2 columns.
2. THE Mansion_Map SHALL scale each Room card's background brightness inversely with its `complexityScore`: a Room with the lowest `complexityScore` in the current list SHALL appear at full brightness, and a Room with the highest `complexityScore` SHALL appear at minimum brightness (no darker than 10% of full brightness), with all intermediate scores mapped linearly between those two bounds.
3. WHERE all Room cards share an equal `complexityScore`, THE Mansion_Map SHALL render all Room cards at full brightness.
4. WHERE a Room has `hasGhost` set to `true`, THE Mansion_Map SHALL render a ghost indicator (👻 or 🫥 emoji or equivalent icon) on that Room card.
5. WHERE a Room has `hasGhost` set to `false`, THE Mansion_Map SHALL render that Room card without a ghost indicator.
6. THE Mansion_Map SHALL apply a spooky Halloween visual theme (dark background, atmospheric styling) to the page, while keeping all Room card labels and interactive control labels readable at a contrast ratio of at least 4.5:1 against their background.
7. IF the `GET /rooms` request fails, THEN THE Mansion_Map SHALL display a plain-text error message indicating that the room data could not be loaded, and SHALL not render any Room cards.
8. WHEN the `GET /rooms` request is in progress, THE Mansion_Map SHALL display a loading indicator and SHALL not render any Room cards.

---

### Requirement 4: Exorcism Flow

**User Story:** As a demo presenter, I want clicking a ghost to trigger a three-agent Coven workflow that diagnoses, fixes, and verifies the bug, so that the audience sees AI agents collaborating to banish the ghost.

#### Acceptance Criteria

1. WHEN a ghost indicator on a Room card is clicked, THE Mansion_Map SHALL send `POST /exorcise/:filename` to Scanner_Server, where `:filename` is the Room's `filename` value.
2. WHEN `POST /exorcise/:filename` is received, THE Scanner_Server SHALL construct a Coven instance using Coven_Framework with three agents: Diagnoser, Fixer, and Verifier, and an initial task string containing the source file's full text content.
3. THE Diagnoser agent SHALL be constructed with a role that instructs it to identify the logical bug in the provided source file and explain the error.
4. THE Fixer agent SHALL be constructed with a role that instructs it to return the complete corrected file content with the bug fixed and no other changes.
5. THE Verifier agent SHALL be constructed with a role that instructs it to vote approve or reject based on whether the fix is valid.
6. WHEN `Coven.run()` completes, THE Scanner_Server SHALL extract the final message in shared memory attributed to the Fixer agent as the proposed fix content.
7. WHEN `Coven.run()` completes, THE Scanner_Server SHALL write the proposed fix content to a Temp_Copy of the source file at a path in the same directory as the original, using a filename that differs from the original filename so the original file is not overwritten.
8. WHEN the Temp_Copy is written, THE Scanner_Server SHALL run Vitest against the Temp_Copy and pass the test result (pass or fail) to `Coven.vote()` as the proposal string.
9. WHEN `Coven.vote()` resolves with a VoteResult of `approved`, THE Scanner_Server SHALL overwrite the original source file with the Temp_Copy content and update the Room's `hasGhost` to `false`.
10. WHEN `Coven.vote()` resolves with a VoteResult of `rejected`, THE Scanner_Server SHALL discard the Temp_Copy, leave the original source file unchanged, and respond to the pending `POST /exorcise/:filename` request with HTTP 200 and a body indicating a `rejected` status.
11. IF `POST /exorcise/:filename` is called with a filename that does not correspond to any Sample_Project source file, THEN THE Scanner_Server SHALL respond with HTTP 404.
12. IF Vitest exits with a non-zero code and produces no parseable test result output during exorcism, THEN THE Scanner_Server SHALL respond with HTTP 500 and emit an error event via SSE before closing the stream.
13. WHEN `Coven.vote()` resolves with a VoteResult of `approved` and the original source file has been overwritten, THE Scanner_Server SHALL respond to the pending `POST /exorcise/:filename` request with HTTP 200 and a body indicating an `approved` status.

---

### Requirement 5: Live SSE Streaming

**User Story:** As a demo presenter, I want agent events to stream to the browser in real time, so that the audience can follow the exorcism as it unfolds.

#### Acceptance Criteria

1. THE Scanner_Server SHALL expose a `GET /exorcise/:filename/events` SSE endpoint that sends Coven events to the browser as they are emitted during an active exorcism.
2. WHEN a Coven event is emitted during an exorcism, THE Scanner_Server SHALL forward that event to all connected SSE clients for that filename as a Server-Sent Event with `data:` set to the JSON-serialized event object.
3. THE Scanner_Server SHALL set the `Content-Type` response header to `text/event-stream` and disable response buffering for all SSE connections.
4. WHEN the exorcism completes (vote resolves), THE Scanner_Server SHALL send a final SSE message with `event: done` and `data:` set to a JSON object containing the final `hasGhost` boolean value, and then close the SSE stream.
5. WHEN the Mansion_Map receives an SSE event of type `agent-message`, THE Mansion_Map SHALL append the agent name and message content to the Séance_Log panel.
6. WHEN the Mansion_Map receives an SSE event of type `agent-thinking`, THE Mansion_Map SHALL append an indicator to the Séance_Log panel showing which agent is thinking.
7. WHEN the Mansion_Map receives an SSE event of type `vote-cast` or `vote-result`, THE Mansion_Map SHALL append the vote details to the Séance_Log panel.
8. WHEN the Mansion_Map receives a `done` SSE event, THE Mansion_Map SHALL close the EventSource connection and update the Room card to reflect the `hasGhost` value from the event's `data:` payload.
9. IF the SSE connection is closed by the client before the exorcism completes, THEN THE Scanner_Server SHALL continue the exorcism to completion and store the event log without streaming further events.
10. WHEN a client connects to `GET /exorcise/:filename/events` for a valid filename, THE Scanner_Server SHALL accept the connection even if no exorcism is currently active for that filename (the client opens the stream before issuing the POST, because the server runs the workflow inside the POST request). THE Scanner_Server SHALL NOT return 404 for the "no active exorcism" case; it MAY still reject unknown filenames.
11. WHEN a client connects to `GET /exorcise/:filename/events` while an exorcism is already in progress for that filename, THE Scanner_Server SHALL begin streaming only events emitted after the connection is established, with no replay of prior events.

---

### Requirement 6: Replay

**User Story:** As a demo presenter, I want to replay a completed exorcism event by event, so that I can walk the audience through the agent reasoning after it finishes.

#### Acceptance Criteria

1. WHEN an exorcism completes, THE Scanner_Server SHALL store the full event log returned by `Coven.getLog()` in memory, keyed by the source filename, overwriting any previous log for that file.
2. THE Scanner_Server SHALL expose a `GET /exorcise/:filename/log` endpoint that returns the stored event log for the given filename as a JSON array.
3. IF `GET /exorcise/:filename/log` is called for a filename with no stored log, THEN THE Scanner_Server SHALL respond with HTTP 404.
4. IF the Mansion_Map displays a Room and a stored log exists for that Room's filename, THEN THE Mansion_Map SHALL render a "Replay" button on that Room card.
5. WHEN the "Replay" button is clicked, THE Mansion_Map SHALL send `GET /exorcise/:filename/log` to Scanner_Server.
6. WHEN the `GET /exorcise/:filename/log` response is received, THE Mansion_Map SHALL enter replay mode and display the first event from the log in the Séance_Log panel.
7. IF the `GET /exorcise/:filename/log` request fails, THEN THE Mansion_Map SHALL display a plain-text error message in the Séance_Log panel and SHALL NOT enter replay mode.
8. WHILE the Mansion_Map is in replay mode and there are remaining events in the log, WHEN the user clicks the "Next" button, THE Mansion_Map SHALL display the next event in the Séance_Log panel.
9. WHEN all events in the replay log have been displayed, THE Mansion_Map SHALL disable the "Next" button and show a plain-text label indicating the replay is complete.

---

### Requirement 7: MockProvider Fallback

**User Story:** As a demo presenter, I want the app to work correctly without an API key so I can run the demo in environments where LLM access is unavailable.

#### Acceptance Criteria

1. WHEN Scanner_Server starts and `LLM_API_KEY` is not set in the environment, THE Scanner_Server SHALL use Mock_Provider from Coven_Framework for all LLM calls instead of LLM_Provider.
2. WHEN Scanner_Server starts and Mock_Provider is selected, THE Scanner_Server SHALL pre-load Mock_Provider with scripted responses for each of the three Planted_Bugs: a Diagnoser explanation string, a Fixer response containing the complete corrected source text for that file, and a Verifier response containing the word "approve".
3. WHEN Mock_Provider is active and an exorcism is triggered for a file with a Planted_Bug, THE Exorcism_Flow SHALL emit a completion event, the Verifier SHALL vote approve, and the Mansion_Map SHALL transition that file's ghost to the banished state.
4. WHEN Scanner_Server starts and `LLM_API_KEY` is set in the environment, THE Scanner_Server SHALL use LLM_Provider and SHALL NOT use Mock_Provider.
5. THE Scanner_Server SHALL log a plain-text message at startup indicating whether it is running with LLM_Provider or Mock_Provider.
