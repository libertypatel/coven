# Design Document: Haunted House App

## Overview

The Haunted House is an interactive web demo where a React frontend displays a TypeScript project as a "haunted mansion"—each source file is a room, and failing tests manifest as ghosts. Clicking a ghost triggers a backend orchestration of three AI agents (Diagnoser, Fixer, Verifier) using the Coven framework to identify and fix the bug. Agent events stream to the browser in real-time via Server-Sent Events, and exorcism logs can be replayed step-by-step.

The system is composed of:
1. **Sample Project** — 6 TypeScript utility files with 3 planted logical bugs and a Vitest test suite
2. **Scanner Server** — Express HTTP server that analyzes files, runs tests, and orchestrates exorcisms
3. **Mansion Map** — React + Vite frontend that renders the grid UI, displays live events, and replays logs

The application uses the Coven framework (from `packages/coven`) for multi-agent orchestration and falls back to a MockProvider when no LLM API key is configured, ensuring the demo always works.

---

## Architecture

### System Design Overview

### High-Level Data Flow

```
Mansion Map (React)
    ↓
    └─ GET /rooms → Scanner Server
           ↓
       Analyze Sample Project files
       Run Vitest suite
       Return room metadata
    ↓
    └─ POST /exorcise/:filename → Scanner Server
           ↓
       Construct Coven with 3 agents
       Run Coven.run() workflow
       Create Temp_Copy and test
       Call Coven.vote()
       Overwrite source file (if approved)
    ↓
    └─ GET /exorcise/:filename/events (SSE) → Scanner Server
           ↓
       Forward Coven events as they emit
       Send done signal with final hasGhost
    ↓
    └─ GET /exorcise/:filename/log → Scanner Server
           ↓
       Return stored replay log
```

### Component Interaction Model

- **Scanner Server** is the orchestration hub: it manages file analysis, houses the sample project, and coordinates the exorcism workflow.
- **Mansion Map** is a thin client that fetches data, initiates exorcisms, subscribes to SSE events, and renders UI.
- **Coven Framework** provides the multi-agent machinery; Scanner Server instantiates agents and calls `run()` and `vote()`.
- **MockProvider** substitutes for the real LLM provider when `LLM_API_KEY` is missing, using scripted responses for the three planted bugs.

---

## Sample Project

### File Structure

The Sample Project is located at `apps/haunted-house/sample-project/`.

```
apps/haunted-house/sample-project/
├── src/
│   ├── utility1.ts          (Utility function 1)
│   ├── utility2.ts          (Utility function 2)
│   ├── utility3.ts          (Utility function 3 — Planted Bug 1)
│   ├── utility4.ts          (Utility function 4)
│   ├── utility5.ts          (Utility function 5 — Planted Bug 2)
│   ├── utility6.ts          (Utility function 6 — Planted Bug 3)
│   └── __tests__/
│       ├── utility1.test.ts
│       ├── utility2.test.ts
│       ├── utility3.test.ts (Failing)
│       ├── utility4.test.ts
│       ├── utility5.test.ts (Failing)
│       └── utility6.test.ts (Failing)
├── vitest.config.ts         (Vitest configuration)
├── package.json
├── tsconfig.json
└── reset.sh                 (Restore buggy state)
```

### Planted Bugs Distribution

Exactly three logical bugs are seeded into three distinct utility files:

- **Bug 1** in `utility3.ts`: A logical error (e.g., wrong operator, incorrect condition, off-by-one) that causes `utility3.test.ts` to fail.
- **Bug 2** in `utility5.ts`: A logical error that causes `utility5.test.ts` to fail.
- **Bug 3** in `utility6.ts`: A logical error that causes `utility6.test.ts` to fail.

Each bug is a *logical error*, not a syntax error, so the code compiles successfully. This ensures the exorcism workflow can run without immediate compilation failures.

### Reset Mechanism

The `reset.sh` script at `apps/haunted-house/sample-project/reset.sh` restores all source files to their original buggy state. This script:

1. Reads the original buggy versions of all six utility files from a reference directory (e.g., `.original-buggy/`).
2. Copies each file back, overwriting any fixes applied during previous exorcisms.
3. Verifies via SHA-256 checksum that each restored file matches the original.

The reset script enables the demo to be run multiple times without manual intervention.

---

## Components and Interfaces

### Scanner Server Component



The Scanner Server is an Express HTTP application that serves three primary functions: file analysis, test integration, and exorcism orchestration.

### File Analysis & Room Metadata

#### GET /rooms

**Purpose**: Return metadata for all source files in the Sample Project.

**Response Format**:
```json
[
  {
    "filename": "utility1.ts",
    "lineCount": 42,
    "complexityScore": 5,
    "hasGhost": false
  },
  {
    "filename": "utility3.ts",
    "lineCount": 38,
    "complexityScore": 8,
    "hasGhost": true
  }
  // ... (one object per source file)
]
```

**Implementation Steps**:

1. **Line Count**: For each source file, count the number of newline-delimited lines. A file with no newline characters has `lineCount` of 1; an empty file has `lineCount` of 0.

2. **Complexity Scoring**: Count occurrences of tokens: `if`, `for`, `while`, `case`, `&&`, `||`. Matching is case-sensitive; tokens must appear as complete words or operators (e.g., `if` does not match within `ifdef`; `&&` and `||` match wherever they appear).

3. **Test Execution**: Run the Vitest suite with `--reporter=json` to get structured test output. Parse the JSON to identify which test files report at least one failing test.

4. **Ghost Mapping**: For each failing test file, strip the `.test.ts` suffix and match to the corresponding source file. Set `hasGhost` to `true` for files with failing tests; `false` otherwise.

5. **Error Handling**:
   - If Vitest produces unparseable JSON, respond with HTTP 500 and an error message.
   - If Vitest fails to spawn or exits with an OS-level error, respond with HTTP 500.
   - If a test file has no matching source file, ignore it and do not set any `hasGhost` value.

---

### Exorcism Orchestration

#### POST /exorcise/:filename

**Purpose**: Initiate an exorcism workflow for the specified source file.

**Flow**:

1. **Validation**: Check that `:filename` corresponds to an actual Sample Project source file. If not, respond with HTTP 404.

2. **Agent Construction**:
   - **Diagnoser**: Role instruction: "You are a debugging expert. Analyze the provided source file and identify the logical bug it contains. Explain the error clearly."
   - **Fixer**: Role instruction: "You are a code fixer. You will receive a source file with a logical bug. Return the complete corrected file content with the bug fixed and no other changes."
   - **Verifier**: Role instruction: "You are a test verifier. You will vote on whether a proposed fix is valid. Respond with 'approve' if the fix is correct, or 'reject' if it is not."

3. **Coven Instance**: Create a Coven instance with these three agents and an initial task containing the full text of the source file being exorcised.

4. **Run Workflow**: Call `Coven.run(turns)` to orchestrate the agents. The turn count should allow sufficient interaction for diagnosis and fixing (e.g., 2–3 turns).

5. **Extract Fixer Response**: After `run()` completes, examine the shared memory and extract the final message attributed to the Fixer agent as the proposed fix content.

6. **Write Temp_Copy**: Write the proposed fix to a temporary file in the same directory as the original, using a unique filename (e.g., `utility3.temp.ts`) to avoid overwriting the original.

7. **Test Temp_Copy**: Run Vitest against the Temp_Copy. The test result (pass or fail) is the basis for voting.

8. **Voting**: Call `Coven.vote(proposal)` where the proposal is a string indicating whether the Temp_Copy passed tests (e.g., "Tests passed for the fixed file" or "Tests failed").

9. **Vote Decision**:
   - If `vote()` returns `approved`: Overwrite the original source file with the Temp_Copy content. Set that file's `hasGhost` to `false`. Respond with HTTP 200 and `{"status": "approved"}`.
   - If `vote()` returns `rejected`: Discard the Temp_Copy. Leave the original file unchanged. Respond with HTTP 200 and `{"status": "rejected"}`.

10. **Error Handling**:
    - If Vitest exits with a non-zero code and produces no parseable output, respond with HTTP 500 and emit an error event via SSE.
    - If any step throws an unexpected error, emit an error event and respond with HTTP 500.

---

### Event Forwarding

The Scanner Server maintains a mapping of active exorcism streams keyed by filename. When a Coven event is emitted:

1. The event is captured by the EventEmitter (which Coven manages internally).
2. A stream dispatcher forwards the event as JSON to all connected SSE clients for that filename.
3. After `vote()` resolves, a final `done` event is sent with the resulting `hasGhost` state, and the SSE stream is closed.

---

### Replay Log Storage

After an exorcism completes, the Scanner Server stores the full event log returned by `Coven.getLog()` in an in-memory Map keyed by filename. This log persists for the lifetime of the server and can be replayed.

#### GET /exorcise/:filename/log

**Purpose**: Return the stored event log for a completed exorcism.

**Response Format**:
```json
[
  { "type": "agent-thinking", "timestamp": "2024-12-04T10:30:00Z", "payload": { "agentId": "Diagnoser" } },
  { "type": "agent-message", "timestamp": "2024-12-04T10:30:02Z", "payload": { "agentId": "Diagnoser", "content": "The bug is..." } },
  // ... (all events from the exorcism)
]
```

**Error Handling**:
- If no log exists for the filename, respond with HTTP 404.

---

## Exorcism Workflow

### Three-Agent Orchestra

The exorcism is a structured collaboration:

1. **Diagnoser** (Turn 1): Receives the buggy source file and explains what the logical error is.
2. **Fixer** (Turn 2): Receives the Diagnoser's analysis and returns the corrected full file content.
3. **Verifier** (Turn 3, via vote): Receives the test result of the fixed file and votes approve or reject.

The Coven framework manages turn-taking and shared memory, so agents can see prior responses and build on them.

### Temp_Copy Testing Strategy

The Scanner Server writes the proposed fix to a Temp_Copy in the same directory as the original source file, then runs Vitest *only* against the Temp_Copy. This isolation ensures:

- The original file is not overwritten until voting confirms the fix is valid.
- Tests are run against the exact proposed code without side effects.
- If testing fails, the original remains intact and can be retried.

The Temp_Copy is deleted after voting regardless of the outcome (or left in place for debugging, then cleaned up at server startup).

### Vote-Based Fix Application

The vote outcome is binary:

- **Approved** (strictly more than half vote approve): The Temp_Copy content overwrites the original file. The Room's `hasGhost` is set to `false`. Future `GET /rooms` calls will not show a ghost for this file.
- **Rejected** (half or fewer vote approve, or ties): The Temp_Copy is discarded. The original file remains unchanged. The Room's `hasGhost` remains `true`.

---

## Live Event Streaming (SSE)

### SSE Endpoint Design

#### GET /exorcise/:filename/events

**Purpose**: Stream Coven events to the browser in real-time during an active exorcism.

**Setup**:
- Set `Content-Type: text/event-stream`
- Disable response buffering
- Keep the connection open for the duration of the exorcism

**Event Format**:

Each Coven event is forwarded as a single Server-Sent Event:

```
event: message
data: {"type":"agent-message","timestamp":"2024-12-04T10:30:02Z","payload":{"agentId":"Diagnoser","content":"The bug is..."}}

event: message
data: {"type":"agent-thinking","timestamp":"2024-12-04T10:30:03Z","payload":{"agentId":"Fixer"}}

event: done
data: {"hasGhost":false}
```

**Event Handling**:

1. **Stream Subscription**: When a client connects to `GET /exorcise/:filename/events`, subscribe to Coven events for that filename.
2. **Forward Events**: For each Coven event (agent-thinking, agent-message, vote-cast, vote-result, error), immediately write it as an SSE line.
3. **Done Signal**: After `Coven.vote()` resolves, send a final event with `event: done` and `data: {"hasGhost": <boolean>}`, then close the stream.
4. **No Replay**: If a client connects after the exorcism is in progress, only stream events emitted after connection—do not replay prior events.
5. **Connection Errors**: If a client disconnects mid-exorcism, the server continues to completion and stores the full log without further streaming.

### Client Connection Rules

- A client may connect to `GET /exorcise/:filename/events` for any valid filename even when no exorcism is active. The server accepts the connection and does not return 404 for "no active exorcism", because the client opens the stream before the POST (the server runs the workflow inside the POST).
- If multiple clients connect to the same exorcism, all receive the same stream of events.
- The SSE stream is unidirectional (server to client only).

---

## Replay System

### In-Memory Log Storage

After an exorcism completes (vote resolves), the Scanner Server calls `Coven.getLog()` and stores the returned array of events in a Map:

```typescript
private replayLogs = new Map<string, CovenEvent[]>();
// After exorcism completes:
this.replayLogs.set(filename, coven.getLog());
```

This log persists for the server's lifetime. Logs are keyed by filename, so only one log per file is stored (new exorcisms overwrite previous logs).

### Replay Endpoint

#### GET /exorcise/:filename/log

**Response**: JSON array of all events from the stored log.

**Status Codes**:
- 200: Log found and returned
- 404: No log exists for the filename

---

## Frontend Components

### Mansion Map Grid

**Purpose**: Display the grid of Room cards representing each source file.

**Layout**:
- Minimum 2 columns
- Responsive grid that adapts to screen size
- Dark, spooky background (Halloween theme)

**Data Source**: Fetched from `GET /rooms` on component mount.

**Error Handling**:
- If the request fails, display a plain-text error message and do not render any Room cards.
- While the request is in progress, display a loading indicator.

### Room Card Rendering

**Data**: Each Room object contains `filename`, `lineCount`, `complexityScore`, and `hasGhost`.

**Visual Properties**:

1. **Brightness**: Scale inversely with complexity score.
   - Lowest complexity score in the current list → full brightness
   - Highest complexity score → minimum brightness (no darker than 10% of full brightness)
   - Linear interpolation for all intermediate scores
   - If all scores are equal, render all cards at full brightness

2. **Ghost Indicator**: If `hasGhost` is `true`, render a ghost emoji (👻 or 🫥) on the card. If `false`, no ghost.

3. **Title & Labels**: Display the filename and other metadata (line count, complexity score) with plain, readable labels.

4. **Replay Button**: If a replay log exists for the file, display a "Replay" button (visible after an exorcism completes).

### Séance Log Panel

**Purpose**: Display real-time agent events and replay history.

**Display**:

- **During Exorcism**: As SSE events arrive, append them to the log in order:
  - `agent-thinking`: Show "Agent [name] is thinking…"
  - `agent-message`: Show "Agent [name]: [message]"
  - `vote-cast`: Show "Agent [name] votes: [approve/reject]"
  - `vote-result`: Show "Vote result: [approved/rejected] ([X approve, Y reject])"
  - `error`: Show "Error: [message]"

- **During Replay**: Display events one at a time (see replay controls below).

### Replay Controls

**Usage**:

1. User clicks "Replay" button on a Room card.
2. Mansion Map fetches `GET /exorcise/:filename/log`.
3. If successful, Mansion Map enters replay mode and displays the first event in the Séance Log.
4. A "Next" button appears, allowing the user to step through events one by one.
5. When the final event is displayed, the "Next" button is disabled and a "Replay complete" message is shown.

**Error Handling**:
- If the log request fails, display a plain-text error message in the Séance Log and do not enter replay mode.

---

## MockProvider Integration

### Fallback Activation

When Scanner Server starts:

1. Check the environment variable `LLM_API_KEY`.
2. If `LLM_API_KEY` is not set, initialize a `MockProvider` from the Coven framework and use it for all agent chat calls.
3. If `LLM_API_KEY` is set, use the real `LLMProvider` configured by `LLM_BASE_URL` and `LLM_MODEL`.
4. Log a startup message indicating which provider is active.

### Scripted Responses

The MockProvider is pre-loaded with scripted responses for each of the three planted bugs. The structure is:

```typescript
const mockResponses = {
  "utility3.ts": {
    diagnoser: "The bug is in the condition: ... [explanation]",
    fixer: "[complete corrected content of utility3.ts]",
    verifier: "approve"
  },
  "utility5.ts": {
    diagnoser: "The bug is ... [explanation]",
    fixer: "[complete corrected content of utility5.ts]",
    verifier: "approve"
  },
  "utility6.ts": {
    diagnoser: "The bug is ... [explanation]",
    fixer: "[complete corrected content of utility6.ts]",
    verifier: "approve"
  }
};
```

The MockProvider returns these responses in order as agents respond, so an exorcism workflow with MockProvider produces predictable, verifiable output.

### Workflow Guarantee

When MockProvider is active and an exorcism is triggered for any of the three buggy files, the exorcism is guaranteed to:

1. Emit a Diagnoser message explaining the bug.
2. Emit a Fixer message with the corrected source code.
3. Trigger a vote in which the Verifier approves.
4. Result in the file being fixed and `hasGhost` transitioning to `false`.

This ensures the demo always completes successfully without an LLM API.

---

## Data Models

### Core Data Structures

### Room Object

```typescript
interface Room {
  filename: string;        // e.g., "utility3.ts"
  lineCount: number;       // Number of lines in the file
  complexityScore: number; // Count of control flow tokens
  hasGhost: boolean;       // true if any tests fail
}
```

### Coven Event Types

The Coven framework emits five event types (from `packages/coven`):

```typescript
type CovenEvent =
  | AgentThinkingEvent      // { type: "agent-thinking", payload: { agentId } }
  | AgentMessageEvent       // { type: "agent-message", payload: { agentId, content } }
  | VoteCastEvent          // { type: "vote-cast", payload: { agentId, vote } }
  | VoteResultEvent        // { type: "vote-result", payload: { decision, votes } }
  | ErrorEvent;            // { type: "error", payload: { agentId, message } }
```

All events include a `timestamp` (ISO 8601) and `type` discriminator.

### Exorcism Result

```typescript
interface ExorcismResult {
  status: "approved" | "rejected";
  hasGhost: boolean; // Final state after voting
}
```

---

## Error Handling

### HTTP Status Codes and Error Scenarios

### HTTP Status Codes

- **200**: Successful exorcism result or log retrieval
- **404**: File not found, or no log for filename (an inactive exorcism is not a 404 on the events stream)
- **500**: Vitest parse failure, test runner failure, or unexpected error

### Vitest Integration Errors

1. **JSON Parse Failure**: Vitest produces output that cannot be parsed as JSON.
   - Response: HTTP 500 with message "Failed to parse test output"
   - Action: Emit an error event via SSE before closing the stream

2. **Test Runner Failure**: Vitest fails to spawn or exits with an OS-level error.
   - Response: HTTP 500 with message "Test runner failure"
   - Action: Log the error and respond immediately without attempting to parse output

3. **Temp_Copy Test Failure**: The proposed fix's tests fail.
   - Response: This is *not* an error—it's a valid voting scenario. The file is not updated, and the response is HTTP 200 with `status: "rejected"`

### SSE Error Events

If an error occurs during exorcism:

1. An `error` event is emitted via SSE with the error message in the payload.
2. The SSE stream is closed after the error event.
3. The HTTP response to the original `POST /exorcise/:filename` includes error details.

### Invalid Input

- **Missing Filename**: `POST /exorcise/` with no filename → HTTP 404
- **Non-Existent File**: `POST /exorcise/unknown.ts` → HTTP 404
- **Invalid Replay Request**: `GET /exorcise/unknown.ts/log` → HTTP 404

---

## UI/UX Design Principles

### Spooky Theme with Clarity

- **Background**: Dark, atmospheric (e.g., `#1a1a2e` or similar) with subtle gradients or texture
- **Rooms**: Card layout with ghost emoji when haunted
- **Text**: Sufficient contrast (minimum 4.5:1 ratio) for all functional labels
- **Icons**: Halloween-themed (ghosts, spiders, etc.) but not obstructing readability
- **Animations**: Subtle transitions (fade in/out, scale) to show loading and state changes

### Terminology

- Use plain, clear labels for all interactive elements:
  - "Exorcise" (action to fix a bug)
  - "Séance Log" (panel showing agent events)
  - "Replay" (button to step through past events)
  - "Next" (button to move to the next event)

### Real-Time Feedback

- Loading spinner while fetching `/rooms`
- "Thinking…" indicator for each agent
- Live Séance Log updates as SSE events arrive
- Final ghost disappearance animation when exorcism succeeds

---

## Testing Strategy

### Comprehensive Testing Approach

### Unit Test Coverage

**Scanner Server**:
- File analysis (line count, complexity scoring)
- Room metadata generation
- Vitest JSON parsing
- Temp_Copy creation and cleanup
- Error handling for edge cases

**Frontend**:
- Room card rendering with correct complexity shading
- Séance Log event display
- Replay controls state machine
- Error message display

### Integration Tests

- Full exorcism workflow with MockProvider
- SSE event streaming and client connection handling
- Replay log retrieval and playback
- Reset script functionality

### End-to-End Tests (Manual)

- Start server with MockProvider (no API key)
- Mansion Map loads and displays all rooms
- Click ghost on buggy file
- Events stream in real-time
- Vote approves fix
- Ghost disappears; room brightness updates
- Replay button appears and allows step-through
- Reset script restores buggy state

---

## Development Timeline & Scope

This design is scoped for a hackathon with a December 4 deadline. Key constraints:

- **Sample Project**: 6 utility files, 3 planted bugs, 6 test files
- **Scanner Server**: Single Express instance, in-memory storage (no database)
- **Mansion Map**: React with Vite, single-page app
- **No Auth**: Assumes local/trusted environment
- **MockProvider First**: Prioritizes working without LLM access; LLM calls are a bonus feature

---

## Security Considerations

- **No Hardcoded Secrets**: LLM API key is read from environment variables only.
- **Input Validation**: Filename parameter is validated against the known Sample Project files.
- **File Isolation**: The Temp_Copy strategy ensures the original source file is never overwritten until a vote passes.
- **Error Messages**: Error messages do not leak sensitive file paths or system details.
- **CORS**: Configure CORS headers on the Scanner Server if Mansion Map is served from a different origin (or use same-origin setup).

---

## Deployment & Operations

### Environment Variables

- `LLM_API_KEY` (optional): If set, use LLMProvider for real LLM calls; otherwise use MockProvider.
- `LLM_BASE_URL` (optional): Base URL for OpenAI-compatible API (defaults to OpenAI).
- `LLM_MODEL` (optional): LLM model name (e.g., `gpt-4`, defaults to a sensible value).
- `SCANNER_PORT` (optional): Port for Scanner Server (defaults to 3001).
- `CLIENT_PORT` (optional): Port for Mansion Map dev server (defaults to 5173).

### Startup Sequence

1. Scanner Server starts, loads Sample Project files, determines initial Room metadata.
2. Scanner Server logs whether MockProvider or LLMProvider is active.
3. Mansion Map dev server starts (Vite) or is served as a static build.
4. Browser accesses Mansion Map, which connects to Scanner Server on startup.

### Reset & Maintenance

- Run `apps/haunted-house/sample-project/reset.sh` to restore buggy state between demo runs.
- Restart Scanner Server to clear in-memory replay logs.

---

## Open Questions & Future Enhancements

1. **Persistent Logs**: Store replay logs to disk or a database for post-demo analysis.
2. **Multiple Exorcisms**: Support concurrent exorcisms on different files (requires event stream multiplexing).
3. **Custom Bugs**: UI to seed new planted bugs or upload custom Sample Projects.
4. **Performance Metrics**: Display token count, reasoning time, or cost per exorcism.
5. **Internationalization**: Translate UI labels and agent instructions for different languages.

