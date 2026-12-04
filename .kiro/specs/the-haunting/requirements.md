# Requirements Document

## Introduction

The Haunting is a small single-player text escape room in `apps/haunting`, built on the Coven framework. The player moves through three rooms by answering one riddle per room. Three agents run the game: the Game_Master narrates, the Ghost gives a hint every turn, and the Puzzle_Checker votes on each answer. The Game_State decides correctness with code-first riddle matching. A React/Vite front end shows the story, a room tracker, and a live Séance_Log side panel fed by Server-Sent Events. Without an LLM API key, a ScriptedProvider supplies scripted agent output. Saving games, multiple players, and authentication are out of scope.

## Glossary

- **Haunting_Server**: The Express server of the app, listening on port 3002.
- **Haunting_Client**: The React/Vite front end of the app.
- **Game_State**: The in-memory record of the current room index, completion status, and turn count.
- **Room**: One of three fixed stages, each with a description and one riddle.
- **Riddle_Matcher**: The code function that compares a player answer to a room's accepted answers.
- **Game_Master**: The Coven agent that narrates the story each turn.
- **Ghost**: The Coven agent that gives a hint each turn.
- **Puzzle_Checker**: The Coven agent that casts a vote on each submitted answer.
- **Vote**: The Puzzle_Checker's approve or reject decision for an answer, shown to the player.
- **Turn**: One player answer submission and the agent steps it triggers.
- **Séance_Log**: The side panel that lists agent events as they happen.
- **Room_Tracker**: The UI element showing the current room number out of three and which rooms are solved.
- **Agent_Event**: A Coven event describing one agent step.
- **ScriptedProvider**: A scripted provider keyed by room, agent and outcome that never runs out. It returns scripted responses without network calls and replaces coven's queue-based MockProvider for gameplay.
- **LLM_Provider**: The module that calls an OpenAI-compatible API using LLM_BASE_URL, LLM_API_KEY, and LLM_MODEL.
- **Replay**: Re-display of the Agent_Events of the most recent Turn in the Séance_Log.

## Requirements

### Requirement 1: Start the game

**User Story:** As a player, I want to start a three-room escape room, so that I can play a short spooky game.

#### Acceptance Criteria

1. THE Game_State SHALL define exactly three Rooms, each with a description, one riddle, and a list of accepted answers.
2. WHEN a new game starts, THE Game_State SHALL set the current room to Room 1 and the turn count to 0.
3. WHEN a new game starts, THE Game_Master SHALL narrate the description of Room 1.
4. THE Haunting_Server SHALL listen on port 3002.

### Requirement 2: Answer riddles

**User Story:** As a player, I want to type an answer to the riddle, so that I can try to leave each room.

#### Acceptance Criteria

1. WHEN the player submits an answer, THE Riddle_Matcher SHALL compare the answer to the accepted answers of the current Room after trimming leading and trailing whitespace and ignoring letter case.
2. WHEN the Riddle_Matcher finds a match, THE Game_State SHALL advance the current room by one.
3. IF the Riddle_Matcher finds no match, THEN THE Game_State SHALL keep the current room unchanged.
4. THE Game_State SHALL accept an unlimited number of answer attempts per Room.
5. IF the player submits an empty answer after trimming, THEN THE Haunting_Server SHALL reject the submission with an error message and leave the turn count unchanged.
6. WHEN a Turn completes, THE Game_State SHALL increase the turn count by one.

### Requirement 3: Agent roles each turn

**User Story:** As a player, I want the three agents to take part in every turn, so that the game feels like a séance run by a team.

#### Acceptance Criteria

1. WHEN the player submits a valid answer, THE Puzzle_Checker SHALL cast a Vote that matches the Riddle_Matcher result.
2. WHEN the Puzzle_Checker casts a Vote, THE Haunting_Client SHALL display the Vote to the player.
3. WHEN a Turn completes, THE Game_Master SHALL narrate the outcome of the Turn.
4. WHEN a Turn completes and the game is not finished, THE Ghost SHALL give a hint for the current Room.
5. WHEN the player solves Room 3, THE Game_Master SHALL narrate an escape ending and THE Game_State SHALL mark the game as complete.
6. WHILE the game is complete, THE Haunting_Server SHALL reject further answer submissions with an error message.

### Requirement 4: Room tracker

**User Story:** As a player, I want to see my progress, so that I know how far I am from escaping.

#### Acceptance Criteria

1. THE Room_Tracker SHALL display the current room number out of three.
2. WHEN a Room is solved, THE Room_Tracker SHALL mark that Room as solved.
3. WHEN the game is complete, THE Haunting_Client SHALL display an escape message.

### Requirement 5: Live Séance Log

**User Story:** As a player, I want to watch agent activity live, so that I can follow what the agents are doing.

#### Acceptance Criteria

1. THE Haunting_Server SHALL emit one Agent_Event for each Game_Master, Ghost, and Puzzle_Checker step.
2. THE Haunting_Server SHALL stream Agent_Events to the Haunting_Client using Server-Sent Events.
3. WHEN the Haunting_Client receives an Agent_Event, THE Séance_Log SHALL append an entry showing the agent name and event content within 500 ms.
4. THE Haunting_Client SHALL display the Séance_Log as a side panel next to the story view.
5. IF the Server-Sent Events connection closes unexpectedly, THEN THE Haunting_Client SHALL display a connection-lost message.

### Requirement 6: Replay last turn

**User Story:** As a player, I want to replay the last turn, so that I can review what the agents did.

#### Acceptance Criteria

1. WHEN the player activates the Replay control, THE Séance_Log SHALL re-display the Agent_Events of the most recent Turn in their original order.
2. WHILE no Turn has completed, THE Haunting_Client SHALL disable the Replay control.

### Requirement 7: Scripted fallback provider

**User Story:** As a developer, I want the game to run without an LLM key, so that I can demo and test it offline.

#### Acceptance Criteria

1. WHERE LLM_API_KEY is not set, THE Haunting_Server SHALL use the ScriptedProvider for all agent responses.
2. WHERE LLM_API_KEY is set, THE Haunting_Server SHALL use the LLM_Provider for agent responses.
3. THE ScriptedProvider SHALL return a scripted narration, hint, and Vote text for every Room and Turn outcome.
4. IF the LLM_Provider call fails, THEN THE Haunting_Server SHALL use the ScriptedProvider response for that agent step and emit an Agent_Event describing the fallback.
5. THE Haunting_Server SHALL read LLM_BASE_URL, LLM_API_KEY, and LLM_MODEL from environment variables.
6. THE Haunting_Server SHALL decide answer correctness using the Riddle_Matcher result only, regardless of LLM output.

### Requirement 8: Unit tests

**User Story:** As a developer, I want unit tests on the core logic, so that I can trust the game rules.

#### Acceptance Criteria

1. THE Haunting app SHALL include unit tests for the Riddle_Matcher covering exact match, different letter case, surrounding whitespace, and wrong answers.
2. THE Haunting app SHALL include unit tests for the Game_State covering initial state, room advance on correct answer, no advance on wrong answer, unlimited attempts, and completion after Room 3.
3. THE Haunting app SHALL run its tests using Vitest.
