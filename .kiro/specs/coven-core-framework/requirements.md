# Requirements Document

## Introduction

The Coven core framework is a small TypeScript library for multi-agent AI workflows where multiple agents collaborate on a shared task. Agents take turns responding, share a message history, can vote on proposals, and emit typed timestamped events for every step so sessions can be observed live and replayed later. The framework also includes an npm workspaces repo layout with empty placeholder apps and a mock LLM provider for unit testing.

## Glossary

- **Agent**: A named participant with a role description and the ability to generate a response by calling an LLM provider.
- **Coven**: The team coordinator that holds a list of agents, shared memory, and runs agents in turn order.
- **LLM_Provider**: The module that sends chat completion requests to an OpenAI-compatible API and returns the response text.
- **Mock_Provider**: A test double for LLM_Provider that returns scripted responses without making network calls.
- **Shared_Memory**: An ordered list of messages (role + content pairs) visible to all agents in a Coven.
- **Proposal**: A string submitted by any caller on which agents vote approve or reject.
- **Vote**: An approve or reject decision cast by a single agent on a Proposal.
- **VoteResult**: The outcome of a voting round: the final decision (approved or rejected) and the individual votes.
- **Event**: A typed, timestamped record of a single step emitted by the framework during execution.
- **EventLog**: The in-memory ordered collection of all Events emitted in a session.
- **EventEmitter**: The object through which callers subscribe to Events as they are emitted.
- **Session**: A single run of a Coven from start to finish, including all events in emission order.
- **Workspace**: The npm workspaces monorepo root containing `packages/coven`, `apps/haunted-house`, and `apps/haunting`.

---

## Requirements

### Requirement 1: Agent Definition

**User Story:** As a framework user, I want to define an agent with a name, role, and the ability to respond, so that I can build multi-agent workflows with clearly scoped participants.

#### Acceptance Criteria

1. THE Agent SHALL have a `name` property that accepts a non-empty string of 1–256 characters identifying the agent.
2. THE Agent SHALL have a `role` property that accepts a non-empty string of 1–2048 characters describing the agent's purpose.
3. WHEN `Agent.respond(messages)` is called with a non-empty list of messages, where each message contains at least a role indicator and a text content field, THE Agent SHALL call LLM_Provider with the agent's `role` as the system prompt and the provided messages as the conversation history.
4. WHEN LLM_Provider returns a response, THE Agent SHALL return the text content of the first response choice as a string.
5. IF LLM_Provider throws an error, THEN THE Agent SHALL propagate that error to the caller without modification.
6. IF `Agent.respond(messages)` is called with an empty list, THEN THE Agent SHALL throw an error indicating that at least one message is required.

---

### Requirement 2: LLM Provider Module

**User Story:** As a framework user, I want LLM calls routed through a single provider module configured by environment variables, so that I can swap models or endpoints without changing agent code.

#### Acceptance Criteria

1. THE LLM_Provider SHALL read `LLM_BASE_URL`, `LLM_API_KEY`, and `LLM_MODEL` from environment variables at initialization.
2. WHEN `LLM_Provider.chat(systemPrompt, messages)` is called, where `systemPrompt` is a string and `messages` is an array of objects each containing a `role` string and a `content` string, THE LLM_Provider SHALL send a chat completion request to the OpenAI-compatible API at `LLM_BASE_URL` using `LLM_MODEL` and authenticate with `LLM_API_KEY`.
3. WHEN the API returns an HTTP 2xx response, THE LLM_Provider SHALL return the `content` field of the first choice message as a string.
4. IF any of `LLM_BASE_URL`, `LLM_API_KEY`, or `LLM_MODEL` are missing at initialization, THEN THE LLM_Provider SHALL throw a configuration error describing which variable is absent.
5. IF the API returns an HTTP 4xx or 5xx response, THEN THE LLM_Provider SHALL throw an error that includes the HTTP status code and response body.
6. IF the API request fails due to a network error or no response is received within 30 seconds, THEN THE LLM_Provider SHALL throw an error indicating a network or timeout failure.
7. THE Mock_Provider SHALL implement a `chat(systemPrompt, messages)` method with the same signature as LLM_Provider and return scripted string responses in the order they were registered, without making any network calls.
8. IF Mock_Provider.chat is called more times than scripted responses are registered, THEN THE Mock_Provider SHALL throw an error indicating the response queue is exhausted.

---

### Requirement 3: Coven Team Coordinator

**User Story:** As a framework user, I want a team coordinator that runs agents in turns on a shared task, so that agents can collaborate and build on each other's responses.

#### Acceptance Criteria

1. THE Coven SHALL accept a non-empty list of agents and an initial task string at construction time.
2. WHEN `Coven.run(turns)` is called with a positive integer, THE Coven SHALL invoke each agent's `respond(sharedMemory)` method in round-robin order, passing the current Shared_Memory list as the argument, for the requested number of turns.
3. WHEN an agent's `respond(sharedMemory)` returns a response, THE Coven SHALL append that response to Shared_Memory as a message with the agent's name as the role before invoking the next agent.
4. THE Coven SHALL make the complete, unfiltered Shared_Memory list available to each agent by passing it as the argument to `respond()` at the time of that agent's turn.
5. WHEN `Coven.run()` completes all turns, THE Coven SHALL return the final Shared_Memory list.
6. IF `Coven.run()` is called with a value that is zero, negative, or not an integer, THEN THE Coven SHALL throw an error indicating a valid positive integer is required.
7. IF an empty list of agents is provided at construction time, THEN THE Coven SHALL throw an error indicating at least one agent is required.
8. IF an agent's `respond()` throws during `Coven.run()`, THEN THE Coven SHALL propagate the error to the caller without modifying Shared_Memory for that turn.

---

### Requirement 4: Voting

**User Story:** As a framework user, I want agents to vote on a proposal so that the team can reach a majority decision programmatically.

#### Acceptance Criteria

1. WHEN `Coven.vote(proposal)` is called with a Proposal string of 1 to 10,000 characters, THE Coven SHALL ask each agent to cast a Vote of approve or reject by calling `respond()` with the proposal.
2. WHEN an agent's `respond()` returns, THE Coven SHALL parse that agent's response as either approve or reject; a response containing the word "approve" (case-insensitive) SHALL be counted as approve, and any other response SHALL be counted as reject.
3. WHEN all agents have voted, THE Coven SHALL determine the VoteResult as approved if strictly more than half the votes are approve, and rejected otherwise.
4. WHEN `Coven.vote()` resolves, THE Coven SHALL return a VoteResult containing the final decision and each agent's individual Vote.
5. WHEN an agent's individual Vote is cast, THE Coven SHALL emit a Vote event for that Vote.
6. WHEN the final VoteResult is determined, THE Coven SHALL emit a VoteResult event containing the final decision.
7. IF `Coven.vote(proposal)` is called with a Proposal string that is null, undefined, or empty, THEN THE Coven SHALL reject the returned promise with an error indicating the proposal is invalid without calling `respond()` on any agent.
8. IF an agent's `respond()` throws or rejects during voting, THEN THE Coven SHALL count that agent's Vote as reject and continue collecting votes from the remaining agents.

---

### Requirement 5: Typed Event Log

**User Story:** As a framework user, I want every agent step recorded as a typed timestamped event, so that I can observe a session live and replay it in order.

#### Acceptance Criteria

1. THE Coven SHALL emit a typed Event for each of the following steps: agent-thinking (before `respond()` is called), agent-message (after a response is received), vote-cast (when an agent casts a Vote), vote-result (when a VoteResult is determined), and error (when an error propagates out of an agent or provider call).
2. THE Coven SHALL include in every emitted Event: a `type` field set to one of the five discriminant strings defined in criterion 1, an ISO 8601 `timestamp` string recorded at the moment of emission, and a `payload` object containing at minimum the `agentId` of the agent involved; vote-cast and vote-result payloads SHALL also include the `Vote` value; error payloads SHALL also include the error message string.
3. THE EventLog SHALL store every emitted Event in emission order and retain all stored Events for the entire lifetime of the Coven instance.
4. WHEN `Coven.getLog()` is called, THE EventLog SHALL return an array of all stored Events in emission order.
5. THE EventLog's stored Events SHALL be immutable after being added; the array returned by `getLog()` SHALL be a new array instance such that adding to or removing from it does not affect the internal log, and each returned Event object SHALL be a copy such that modifying its properties does not affect the stored Event.
6. WHEN a Coven instance is created, THE Coven SHALL expose a subscription mechanism that allows callers to register a callback receiving each Event at the moment it is emitted, before it is stored in the EventLog.

---

### Requirement 6: Live Event Subscription

**User Story:** As a framework user, I want to subscribe to events as they are emitted, so that I can display agent activity in real time.

#### Acceptance Criteria

1. THE EventEmitter SHALL allow callers to register a callback via `Coven.on(eventType, callback)` to receive Events of a specific type as they are emitted; if the same `(eventType, callback)` pair is registered more than once, the EventEmitter SHALL treat it as a single registration and invoke that callback exactly once per matching emission.
2. THE EventEmitter SHALL allow callers to register a catch-all callback via `Coven.on('*', callback)` to receive all Events regardless of type.
3. WHEN an Event is emitted, THE EventEmitter SHALL first invoke all registered callbacks whose eventType matches the emitted Event's type in registration order, then invoke all catch-all (`'*'`) callbacks in registration order, all synchronously before returning control to the emitting code.
4. WHEN `Coven.off(eventType, callback)` is called, THE EventEmitter SHALL stop delivering future Events of that type to the specified callback, where `eventType` may be a specific type or `'*'`; IF the specified callback is not currently registered for that eventType, THEN THE EventEmitter SHALL treat the call as a no-op without throwing an error.
5. IF a registered callback throws an error, THEN THE EventEmitter SHALL catch that error, emit an error Event with the callback's exception as the payload, and continue invoking the remaining callbacks.

---

### Requirement 7: Unit Tests

**User Story:** As a developer, I want unit tests for every framework module using Vitest and Mock_Provider, so that I can verify correctness without network calls.

#### Acceptance Criteria

1. THE Test_Suite SHALL include unit tests for the Agent module covering: successful response generation, LLM_Provider error propagation where Agent rejects with the same error object, and correct system prompt construction where the system prompt contains the agent's configured role string.
2. THE Test_Suite SHALL include unit tests for LLM_Provider covering: missing environment variable error thrown before any API call, successful response parsing where the returned string equals the content field of the response, and API error handling.
3. THE Test_Suite SHALL include unit tests for Mock_Provider covering: scripted response delivery in the order they were registered, and exhausted queue error thrown when called with no remaining responses.
4. THE Test_Suite SHALL include unit tests for Coven covering: round-robin turn execution where each agent is called exactly once per round in registration order, Shared_Memory accumulation where each response is appended before the next agent runs, and invalid turn count error when turns is less than 1.
5. THE Test_Suite SHALL include unit tests for voting covering: approve majority result where more than half the votes are approve, reject majority result, and tied vote where approval and rejection counts are equal resulting in rejected.
6. THE Test_Suite SHALL include unit tests for the EventLog covering: event ordering, immutability where mutating the returned snapshot array does not alter internal state, and correct event types where the type field matches the documented event type for each step.
7. THE Test_Suite SHALL include unit tests for EventEmitter covering: specific-type subscription, catch-all subscription, unsubscribe, and callback error isolation where an error thrown in one listener does not prevent remaining listeners from being called.

---

### Requirement 8: Workspace Layout

**User Story:** As a developer, I want the repo set up as npm workspaces, so that the framework and future apps share one `node_modules` and can reference each other by package name.

#### Acceptance Criteria

1. THE Workspace SHALL contain a root `package.json` that declares npm workspaces pointing to `packages/coven`, `apps/haunted-house`, and `apps/haunting`.
2. THE Workspace SHALL contain a `packages/coven` directory with its own `package.json` that sets `name` to `@coven/coven`, declares a `main` entry point, and lists Vitest as a dev dependency for a TypeScript package.
3. THE Workspace SHALL contain an `apps/haunted-house` directory with a `package.json` that includes at minimum `name`, `version`, and a `dependencies` field listing `@coven/coven`.
4. THE Workspace SHALL contain an `apps/haunting` directory with a `package.json` that includes at minimum `name`, `version`, and a `dependencies` field listing `@coven/coven`.
5. THE Workspace root SHALL include a `tsconfig.json` with `strict` set to `true` and a `paths` mapping that resolves `@coven/coven` to the `packages/coven` source entry point.
