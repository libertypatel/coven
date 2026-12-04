# Implementation Plan: Haunted House App

## Overview

The Haunted House app is a React + Express + Coven demo where AI agents fix bugs in a sample TypeScript project. This task list breaks down the implementation into discrete, executable steps across three main areas: Sample Project setup, Scanner Server backend, and Mansion Map frontend. Tasks are organized to enable parallel work while respecting data flow dependencies (backend APIs before frontend integration).

MockProvider is prioritized to ensure the demo works without an LLM API key. The timeline targets the December 4 deadline with a focus on small, testable steps.

---

## Tasks

### 1. Project Setup & Configuration

- [x] 1.1 Create app directory structure
  - Create `apps/haunted-house/sample-project/src/`, `apps/haunted-house/server/`, `apps/haunted-house/client/` directories
  - Create `package.json` files for each app with TypeScript, Vitest, React, Vite, and Express dependencies
  - Create root `tsconfig.json` with strict mode enabled
  - Create `.env.example` with LLM_API_KEY, LLM_BASE_URL, LLM_MODEL placeholders
  - _Requirements: 1.1, 2.1_

- [x] 1.2 Set up Vitest configuration for Sample Project
  - Create `apps/haunted-house/sample-project/vitest.config.ts` with JSON reporter support
  - Configure Vitest to output JSON on demand via `--reporter=json` flag
  - Verify test command runs correctly (`npm test`)
  - _Requirements: 1.3, 2.4_

- [x] 1.3 Initialize React + Vite client project
  - Create `apps/haunted-house/client/vite.config.ts`
  - Create base React entry point and HTML template
  - Configure dev server to run on port 5173 (or configurable via env var)
  - Verify dev build works (`npm run dev`)
  - _Requirements: 3.1_

- [x] 1.4 Initialize Express server
  - Create `apps/haunted-house/server/index.ts` with basic Express setup
  - Configure CORS and SSE headers defaults
  - Load environment variables from `.env` with fallback to defaults
  - Log startup message indicating which LLM provider is active
  - _Requirements: 2.1, 7.5_

### 2. Sample Project: Utility Files & Bugs

- [x] 2.1 Create six utility functions with intentional bugs
  - Create `utility1.ts` to `utility6.ts` in `apps/haunted-house/sample-project/src/`
  - `utility1.ts`, `utility2.ts`, `utility4.ts`: Correct implementations with no bugs
  - `utility3.ts`: Correct implementation with one planted logical bug (e.g., wrong operator, incorrect condition)
  - `utility5.ts`: Correct implementation with one planted logical bug
  - `utility6.ts`: Correct implementation with one planted logical bug
  - Each function should be small but non-trivial (10–20 lines) to demonstrate meaningful complexity scoring
  - Export each function as default or named export
  - _Requirements: 1.1, 1.2_

- [x] 2.2 Create matching test suites
  - Create `utility1.test.ts` to `utility6.test.ts` in `apps/haunted-house/sample-project/src/__tests__/`
  - Each test file contains at least two test cases for its corresponding utility
  - `utility1.test.ts`, `utility2.test.ts`, `utility4.test.ts`: All tests pass
  - `utility3.test.ts`, `utility5.test.ts`, `utility6.test.ts`: At least one test fails due to the planted bug
  - Verify that `npm test` reports exactly 3 failing test files and 3 passing test files
  - _Requirements: 1.3, 1.4_

- [x] 2.3 Create reset.sh script with SHA-256 verification
  - Create `apps/haunted-house/sample-project/.original-buggy/` directory
  - Copy all six buggy utility files to `.original-buggy/` as reference copies
  - Create `reset.sh` script that:
    - Reads each file from `.original-buggy/`
    - Computes its SHA-256 checksum
    - Writes it back to `src/`
    - Verifies the written file's SHA-256 matches the original
    - Exits with error if any verification fails
  - Verify reset.sh works (`bash reset.sh && npm test` should report 3 failing)
  - _Requirements: 1.5, 1.6_

### 3. Scanner Server: File Analysis & Rooms

- [x] 3.1 Implement line count calculation
  - Create `server/lib/file-analysis.ts` with function `calculateLineCount(content: string): number`
  - Count newline-delimited lines: empty file = 0, file with no newline = 1, `line1\nline2\n` = 2
  - Write unit tests covering edge cases (empty file, single line, multiple lines)
  - _Requirements: 2.2_

- [x] 3.2 Implement complexity scoring
  - Create function `calculateComplexityScore(content: string): number` in `file-analysis.ts`
  - Count occurrences of tokens: `if`, `for`, `while`, `case`, `&&`, `||`
  - Matching must be case-sensitive and word-boundary-aware (e.g., `if` does not match `ifdef`)
  - Use regex with word boundaries for `if`, `for`, `while`, `case`; exact match for `&&`, `||`
  - Write unit tests with sample code snippets demonstrating correct tokenization
  - _Requirements: 2.3_

- [x] 3.3 Implement GET /rooms endpoint (without test status)
  - Create `server/routes/rooms.ts` with endpoint that:
    - Scans `sample-project/src/` for all `.ts` files (excluding `__tests__/`)
    - For each file, computes `lineCount` and `complexityScore`
    - Returns array of Room objects with `filename`, `lineCount`, `complexityScore`
    - Includes error handling for file read failures
  - Return HTTP 500 if file scanning fails
  - Write unit tests for Room object generation
  - _Requirements: 2.1, 2.7_

- [x] 3.4 Integrate Vitest JSON parser
  - Create `server/lib/test-runner.ts` with function `runVitest(): Promise<{ failingTestFiles: string[] }>`
  - Run Vitest with `--reporter=json` flag and capture JSON output
  - Parse JSON output to extract test file results
  - Identify which test files have at least one failing test
  - Return array of failing test file names (e.g., `["utility3.test.ts", "utility5.test.ts", "utility6.test.ts"]`)
  - Handle parsing errors (invalid JSON) → return Promise rejection with descriptive error
  - Write unit tests with sample JSON output
  - _Requirements: 2.4_

- [x] 3.5 Implement ghost mapping (hasGhost field)
  - Extend GET /rooms to call `runVitest()` and map failing test files to source files
  - For each failing test file (e.g., `utility3.test.ts`), strip `.test.ts` and match to source file (e.g., `utility3.ts`)
  - Set `hasGhost: true` for matched files, `hasGhost: false` for all others
  - Add `hasGhost` field to Room object
  - If Vitest fails, respond with HTTP 500 and error message
  - Write integration tests verifying correct ghost mapping
  - _Requirements: 2.5, 2.6_

- [x] 3.6 Add error handling to GET /rooms
  - Return HTTP 500 if Vitest JSON parsing fails with clear error message
  - Return HTTP 500 if Vitest process fails to spawn or exits with OS error
  - Log detailed errors server-side; return generic errors to client
  - Write tests for error scenarios (mocking Vitest failures)
  - _Requirements: 2.4, 2.8_

### 4. Scanner Server: MockProvider & LLM Integration

- [x] 4.1 Implement LLM provider selection logic
  - Create `server/lib/llm-provider.ts` module that:
    - Checks `process.env.LLM_API_KEY` on startup
    - If set, imports and returns `LLMProvider` from `packages/coven`
    - If not set, imports and returns `MockProvider` from `packages/coven`
    - Logs startup message: "Using [LLMProvider | MockProvider] for LLM calls"
  - Export singleton provider instance for use throughout server
  - Write unit tests with mocked environment variables
  - _Requirements: 7.1, 7.4, 7.5_

- [x] 4.2 Create MockProvider response scripts
  - Create `server/lib/mock-responses.ts` with scripted responses for three planted bugs
  - Define responses for `utility3.ts`, `utility5.ts`, `utility6.ts` with:
    - Diagnoser: Clear explanation of the bug in that file
    - Fixer: Complete corrected source code with bug fixed
    - Verifier: Response containing "approve"
  - Write function `getMockResponses(filename: string): { diagnoser, fixer, verifier } | null`
  - If filename is not in the scripted set, return null (not a planted bug file)
  - Write unit tests verifying response availability for each file
  - _Requirements: 7.2_

- [x] 4.3 Integrate MockProvider into Coven initialization
  - Modify exorcism orchestration to use provider from `llm-provider.ts` module
  - Verify that Coven agents receive responses from MockProvider when active
  - Write integration test: exorcism with MockProvider for one planted bug file
  - Verify that vote result is "approved" and file is updated
  - _Requirements: 7.3_

### 5. Scanner Server: Exorcism Orchestration

- [x] 5.1 Implement POST /exorcise/:filename endpoint (skeleton)
  - Create `server/routes/exorcise.ts` with POST handler
  - Validate `:filename` against list of Sample Project source files
  - Return HTTP 404 if filename does not exist
  - Return HTTP 404 if filename is not a `.ts` file in `sample-project/src/`
  - Add error handler for unexpected errors (HTTP 500)
  - Write unit tests for validation logic
  - _Requirements: 4.1, 4.11_

- [x] 5.2 Implement Coven instance creation
  - Create `server/lib/exorcism.ts` module with function `createCovenInstance(filename: string, sourceCode: string): Coven`
  - Define three agent objects with role instructions:
    - **Diagnoser**: "You are a debugging expert. Analyze the provided source file and identify the logical bug it contains. Explain the error clearly."
    - **Fixer**: "You are a code fixer. You will receive a source file with a logical bug. Return the complete corrected file content with the bug fixed and no other changes."
    - **Verifier**: "You are a test verifier. You will vote on whether a proposed fix is valid. Respond with 'approve' if the fix is correct, or 'reject' if it is not."
  - Create Coven with these agents and initial task set to full source code
  - Return Coven instance ready for `run()`
  - Write unit tests verifying Coven construction
  - _Requirements: 4.2, 4.3, 4.4, 4.5_

- [x] 5.3 Implement Coven.run() orchestration
  - Add function `runExorcism(coven: Coven, turns: number = 3): Promise<Coven>`
  - Call `coven.run(turns)` to orchestrate agent turns
  - Capture and store events emitted during run via event listener
  - After run completes, extract Fixer's final message as proposed fix
  - Return updated Coven instance with captured events
  - Write integration test: mock agents respond and Fixer response is extracted
  - _Requirements: 4.2, 4.6_

- [x] 5.4 Implement Temp_Copy creation and testing
  - Add function `testProposedFix(filename: string, proposedContent: string): Promise<boolean>`
  - Create temporary file at `sample-project/src/.[filename].temp.ts`
  - Write proposed content to temporary file
  - Run Vitest against the temporary file only
  - Parse test output and determine if tests pass
  - Return boolean: true if tests pass, false if tests fail
  - Clean up temporary file after testing
  - Write unit tests with mocked file operations
  - _Requirements: 4.6, 4.7, 4.8_

- [x] 5.5 Implement Coven.vote() and file overwrite logic
  - Add function `applyVote(filename: string, proposed: string, voteResult: VoteResult): Promise<void>`
  - If `voteResult.decision === 'approved'`:
    - Overwrite original source file with proposed content
    - Update in-memory Room's `hasGhost` to `false`
  - If `voteResult.decision === 'rejected'`:
    - Discard proposed content (temp file already cleaned)
    - Leave original file unchanged
    - Room's `hasGhost` remains `true`
  - Write unit tests for both outcomes
  - _Requirements: 4.9, 4.10_

- [x] 5.6 Wire exorcism workflow into POST /exorcise/:filename
  - In POST handler:
    1. Read source file content
    2. Create Coven instance
    3. Run exorcism workflow (run → extract fixer response → test → vote → apply)
    4. Store final event log in replay logs map
    5. Send HTTP 200 with result object: `{ status: "approved" | "rejected", hasGhost: boolean }`
  - Add error handling: HTTP 500 on unexpected errors
  - Write integration test: full exorcism workflow with MockProvider
  - _Requirements: 4.1–4.13_

### 6. Scanner Server: Event Streaming (SSE)

- [x] 6.1 Implement SSE connection management
  - Create `server/lib/event-stream.ts` module to manage active SSE streams
  - Export class `EventStreamManager` with methods:
    - `subscribeToExorcism(filename: string, res: Response): void` — Register client for SSE
    - `unsubscribeFromExorcism(filename: string): void` — Unregister client
    - `broadcastEvent(filename: string, event: CovenEvent): void` — Send event to all subscribers
    - `closeStream(filename: string): void` — Close all subscriptions for filename
  - Store subscriptions in Map<filename, Response[]>
  - Write unit tests for subscription lifecycle
  - _Requirements: 5.1, 5.2_

- [x] 6.2 Implement GET /exorcise/:filename/events SSE endpoint
  - Create `server/routes/events.ts` with GET handler
  - Set response headers: `Content-Type: text/event-stream`, disable buffering
  - Accept the connection for any valid filename, even if no exorcism is active
  - Subscribe response to EventStreamManager
  - Add error handler for unexpected failures
  - Write unit tests for header setup and subscription
  - _Requirements: 5.1_

- [x] 6.3 Connect Coven events to SSE broadcast
  - Modify exorcism workflow to subscribe to Coven event emitter
  - For each event emitted (agent-thinking, agent-message, vote-cast, vote-result, error):
    - Broadcast event via EventStreamManager.broadcastEvent()
  - Format event as SSE line: `event: message\ndata: {...}\n\n`
  - Write integration test: exorcism with mock client listening to events
  - _Requirements: 5.2_

- [x] 6.4 Implement done signal with final hasGhost
  - After `coven.vote()` resolves, send final SSE event:
    - `event: done`
    - `data: { "hasGhost": true | false }`
  - Close SSE stream after done event
  - Verify EventStreamManager closes all subscriptions for filename
  - Write unit tests for done signal formatting
  - _Requirements: 5.4_

- [x] 6.5 Add SSE connection error handling
  - Handle client disconnect mid-exorcism: exorcism continues to completion, log is stored
  - Handle connection established after exorcism started: only stream new events (no replay)
  - If no active exorcism for filename: still accept the connection (no 404)
  - If SSE connection errors: catch and log, close stream gracefully
  - Write unit tests for error scenarios
  - _Requirements: 5.9, 5.10, 5.11_

### 7. Scanner Server: Replay System

- [x] 7.1 Implement replay log storage
  - Create `server/lib/replay-storage.ts` module
  - Export class `ReplayStorage` with methods:
    - `storeLog(filename: string, events: CovenEvent[]): void`
    - `getLog(filename: string): CovenEvent[] | null`
  - Store logs in Map<filename, CovenEvent[]> in memory
  - New exorcism overwrites previous log for same filename
  - Write unit tests for storage and retrieval
  - _Requirements: 6.1_

- [x] 7.2 Integrate log storage into exorcism workflow
  - Modify POST /exorcise/:filename to store log after vote resolves
  - Call `coven.getLog()` to retrieve full event log
  - Store via `replayStorage.storeLog(filename, log)`
  - Write integration test: exorcism completes and log is stored
  - _Requirements: 6.1_

- [x] 7.3 Implement GET /exorcise/:filename/log endpoint
  - Create `server/routes/replay.ts` with GET handler
  - Retrieve log via `replayStorage.getLog(filename)`
  - If log exists, respond with HTTP 200 and JSON array of events
  - If no log exists, respond with HTTP 404 with error message
  - Write unit tests for both outcomes
  - _Requirements: 6.2, 6.3_

### 8. Mansion Map: React Setup & Grid

- [x] 8.1 Create React component structure
  - Create `client/src/App.tsx` with main layout
  - Create `client/src/components/MansionGrid.tsx` for room grid
  - Create `client/src/components/RoomCard.tsx` for individual room
  - Create `client/src/components/SeanceLog.tsx` for event log panel
  - Create `client/src/hooks/useRooms.ts` for fetching /rooms
  - Create `client/src/api/scanner-server.ts` for API calls
  - Set up basic CSS/Tailwind styling for spooky dark theme
  - _Requirements: 3.1_

- [x] 8.2 Implement useRooms hook and GET /rooms integration
  - Create `useRooms()` custom hook that:
    - Fetches room list from `GET /rooms` on component mount
    - Handles loading state (show spinner)
    - Handles error state (show error message)
    - Stores rooms in state
    - Returns `{ rooms, loading, error }`
  - Write unit tests for data fetching logic
  - Write integration test: hook fetches and displays rooms
  - _Requirements: 3.1, 3.7, 3.8_

- [x] 8.3 Implement complexity-based brightness scaling
  - Create function `calculateBrightness(complexityScore: number, minScore: number, maxScore: number): number`
  - If minScore === maxScore, return 100% (full brightness)
  - Linear interpolation: minScore → 100%, maxScore → 10%
  - Return CSS brightness percentage value (0–100%)
  - Write unit tests with various score ranges
  - _Requirements: 3.2, 3.3_

- [x] 8.4 Implement RoomCard component with ghost indicator
  - Render Room card with:
    - Filename as title
    - Line count and complexity score displayed
    - Background brightness determined by complexity score
    - Ghost emoji (👻) if `hasGhost === true`
    - No ghost indicator if `hasGhost === false`
  - Apply dark, spooky background color to card
  - Verify text contrast ratio ≥ 4.5:1
  - Write component tests: render with/without ghost
  - _Requirements: 3.4, 3.5, 3.6_

- [x] 8.5 Implement MansionGrid component
  - Render grid of RoomCards from useRooms hook
  - Minimum 2 columns, responsive layout
  - Show loading spinner while fetching
  - Show error message if fetch fails (plain text, no rooms rendered)
  - Apply spooky Halloween styling to grid background
  - Write component tests: render rooms, loading, error states
  - _Requirements: 3.1, 3.7, 3.8_

### 9. Mansion Map: Exorcism Trigger & Live Events

- [x] 9.1 Implement RoomCard click handler for exorcism
  - Add click handler to ghost indicator
  - On click, disable ghost indicator (show loading state)
  - Trigger POST /exorcise/:filename request
  - Store exorcism state (in-progress, error, complete) in component
  - Write component tests for click handling
  - _Requirements: 4.1_

- [x] 9.2 Implement SSE event listener
  - Create hook `useSSEEvents(filename: string | null)`
  - If filename is set, open EventSource to `GET /exorcise/:filename/events`
  - On SSE message, parse and store event in hook state
  - On "done" event, close EventSource and update Room's `hasGhost`
  - On connection error, display error message
  - Return `{ events, isListening, error }`
  - Write unit tests for event subscription
  - _Requirements: 5.1, 5.2_

- [x] 9.3 Implement SeanceLog component for real-time display
  - Display events from `useSSEEvents` hook in scrollable panel
  - For each event type, render appropriate content:
    - `agent-thinking`: "Agent [name] is thinking…"
    - `agent-message`: "Agent [name]: [message]"
    - `vote-cast`: "Agent [name] votes: [approve/reject]"
    - `vote-result`: "Vote result: [decision] ([X approve, Y reject])"
    - `error`: "Error: [message]"
  - Auto-scroll to latest event
  - Write component tests for event rendering
  - _Requirements: 5.5, 5.6, 5.7_

- [x] 9.4 Implement done signal handling
  - When `done` event received in useSSEEvents:
    - Extract `hasGhost` from event data
    - Close EventSource
    - Update parent Room's ghost status
    - Emit callback to parent component
  - Display "Exorcism complete" message in SeanceLog
  - Update Room card to remove ghost emoji if approved
  - Write integration test: mock SSE done signal updates room
  - _Requirements: 5.8, 5.4_

- [x] 9.5 Add error handling for exorcism failures
  - If POST /exorcise fails (HTTP error), display error message in SeanceLog
  - If SSE connection fails, display a generic connection error message
  - If Vitest error during exorcism, display error event in SeanceLog
  - Log server-side errors; show generic messages to user
  - Write component tests for error handling
  - _Requirements: 5.4, 5.9, 5.12_

### 10. Mansion Map: Replay System

- [x] 10.1 Add replay button to RoomCard
  - Determine if log exists for Room (requires prop from parent or query on mount)
  - If log exists, render "Replay" button on RoomCard
  - If no log, button is not rendered
  - On click, trigger replay mode in parent (Mansion Map)
  - Write component tests: render replay button conditionally
  - _Requirements: 6.4_

- [x] 10.2 Implement replay fetching and display
  - Create hook `useReplay(filename: string | null)`
  - On fetch, GET /exorcise/:filename/log
  - If successful, store events array and set current event index to 0
  - Display first event in SeanceLog
  - If error (HTTP 404), show error message and do not enter replay mode
  - Return `{ events, currentIndex, error, isLoading }`
  - Write unit tests for fetch and error handling
  - _Requirements: 6.2, 6.5, 6.7_

- [x] 10.3 Implement replay controls (Next button)
  - Create ReplayControls component with "Next" button
  - Show current event number and total event count
  - On "Next" click, increment current event index
  - Display next event in SeanceLog via event update
  - Disable "Next" button when on final event
  - Show "Replay complete" label when final event displayed
  - Write component tests for button enable/disable logic
  - _Requirements: 6.8, 6.9_

- [x] 10.4 Wire replay into Mansion Map
  - Add state to track active replay (filename or null)
  - On "Replay" button click from RoomCard, set active filename
  - Switch SeanceLog to replay mode (display useReplay events instead of SSE)
  - Show ReplayControls when in replay mode
  - On "Back" or close replay, return to normal mode
  - Write integration test: click room → trigger exorcism → events stream → replay events step-through
  - _Requirements: 6.4–6.9_

### 11. Integration & Error Handling

- [x] 11.1 Test full exorcism workflow with MockProvider (no API key)
  - Set up environment without LLM_API_KEY
  - Start Scanner Server (verify MockProvider is active)
  - Start Mansion Map
  - Fetch rooms, verify 3 ghosts appear
  - Click ghost on `utility3.ts`
  - Verify SSE events stream in real-time
  - Verify vote approves, file is fixed, ghost disappears
  - Verify "Replay" button appears
  - Click "Replay", step through events
  - Verify no errors; flow completes successfully
  - _Requirements: 7.3, All_

- [x] 11.2 Test reset script functionality
  - Run exorcism to fix a file
  - Verify file is modified
  - Run `bash sample-project/reset.sh`
  - Verify SHA-256 checksums match originals
  - Run `npm test` in sample project; verify 3 failing again
  - _Requirements: 1.5, 1.6_

- [x] 11.3 Test server error scenarios
  - Simulate Vitest JSON parse failure → verify GET /rooms returns HTTP 500
  - Simulate invalid filename in POST /exorcise → verify HTTP 404
  - Simulate SSE connection when no active exorcism → verify connection is accepted (no 404)
  - Simulate replay log request for non-existent file → verify HTTP 404
  - Write integration tests for all error codes
  - _Requirements: 2.4, 2.8, 4.11, 5.10, 6.3_

- [x] 11.4 Test frontend error display
  - Simulate server error responses (500, 404)
  - Verify error messages display clearly in UI (plain text, readable)
  - Verify no Room cards render when GET /rooms fails
  - Verify SeanceLog shows error message when exorcism fails
  - Verify no crash occurs on network errors
  - Write component tests for error boundaries
  - _Requirements: 3.7, 5.4_

- [x] 11.5 Verify accessibility & contrast
  - Check all functional labels for readability
  - Verify text contrast ratio ≥ 4.5:1 against backgrounds
  - Test with browser DevTools accessibility checker
  - Ensure ghost indicator does not block text readability
  - Document any accessibility limitations
  - _Requirements: 3.6_

### 12. Final Validation & Demo Readiness

- [x] 12.1 End-to-end demo walkthrough
  - Load Mansion Map in browser
  - Verify grid displays 6 rooms with correct line counts and complexity scores
  - Verify 3 ghosts appear (buggy files)
  - Click ghost on utility3; watch events stream live
  - Verify vote approves, file is fixed, ghost disappears
  - Click ghost on utility5; watch events stream live
  - Verify vote approves, file is fixed
  - Click ghost on utility6; verify same flow
  - All rooms now ghost-free
  - Run reset.sh; verify ghosts reappear on reload
  - Click "Replay" on one fixed room; step through events
  - Verify full flow works without LLM API key
  - _Requirements: All_

- [x] 12.2 Verify startup logging and configuration
  - Start server without LLM_API_KEY; verify log message indicates MockProvider
  - Start server with LLM_API_KEY set; verify log message indicates LLMProvider
  - Verify .env.example documents all required variables
  - Create README with setup instructions and environment variable reference
  - _Requirements: 7.4, 7.5_

- [x] 12.3 Clean up temporary files and debug logs
  - Verify no `.temp.ts` files left in sample-project/src/ after exorcism
  - Remove any console.log debug statements from production code
  - Verify build succeeds without warnings
  - _Requirements: 5.4_

- [x] 12.4 Prepare for Dec 4 deadline
  - Review all tasks marked complete
  - Verify test suite passes (npm test)
  - Verify build succeeds (npm run build)
  - Verify dev server runs (npm run dev)
  - Document any known limitations or future enhancements
  - Commit all code with clear commit messages
  - _Requirements: All_

---

## Notes

- **Task Dependencies**: Backend tasks (3–7) can proceed in parallel with frontend setup (8). Frontend integration (9–10) depends on backend endpoints being available.
- **MockProvider Priority**: Tasks 4.1–4.3 ensure the demo works without an API key. LLM provider is a bonus feature.
- **Testing Throughout**: Each task includes unit tests; integration tests in sections 5–7 validate end-to-end flows.
- **Reset Script**: Critical for demo reusability; task 11.2 validates SHA-256 verification.
- **Error Messages**: All user-facing errors are plain text, non-technical; logs can be verbose for debugging.
- **Accessibility**: Task 11.5 ensures contrast ratios meet WCAG standards; full expert review not required for hackathon scope.
- **Complexity Scoring**: Token matching in task 3.2 is the most error-prone logic; unit tests are essential.
- **SSE Stability**: Tasks 6.5 and 9.5 handle edge cases (disconnect, missing exorcism, errors).
- **Hackathon Scope**: All tasks target the Dec 4 deadline. Future enhancements (persistent logs, concurrent exorcisms, custom bugs) are out of scope.

---

## Task Dependency Graph

```json
{
  "waves": [
    {
      "id": 0,
      "tasks": [
        "1.1",
        "1.2",
        "1.3",
        "1.4"
      ]
    },
    {
      "id": 1,
      "tasks": [
        "2.1",
        "2.2",
        "2.3",
        "3.1",
        "3.2",
        "3.3",
        "4.1",
        "8.1"
      ]
    },
    {
      "id": 2,
      "tasks": [
        "3.4",
        "3.5",
        "3.6",
        "4.2",
        "4.3",
        "8.2",
        "8.3",
        "8.4",
        "8.5"
      ]
    },
    {
      "id": 3,
      "tasks": [
        "5.1",
        "5.2",
        "5.3",
        "5.4",
        "5.5",
        "5.6",
        "6.1",
        "6.2",
        "7.1",
        "7.2",
        "7.3"
      ]
    },
    {
      "id": 4,
      "tasks": [
        "6.3",
        "6.4",
        "6.5",
        "9.1",
        "9.2",
        "9.3",
        "9.4",
        "9.5"
      ]
    },
    {
      "id": 5,
      "tasks": [
        "10.1",
        "10.2",
        "10.3",
        "10.4"
      ]
    },
    {
      "id": 6,
      "tasks": [
        "11.1",
        "11.2",
        "11.3",
        "11.4",
        "11.5"
      ]
    },
    {
      "id": 7,
      "tasks": [
        "12.1",
        "12.2",
        "12.3",
        "12.4"
      ]
    }
  ]
}
```
