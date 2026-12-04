import type { Agent, CovenEvent } from '@coven/coven';
import type { GameAgents } from './agents';
import type { GameState, GameStateSnapshot } from './game-state';
import { encodeKey, lookupScript, type ScriptKey } from './scripted-provider';

export type EmitFn = (event: CovenEvent) => void;

let lastTurn: CovenEvent[] | null = null;

/** Events of the most recent answer turn, or null if none yet. */
export function getLastTurn(): CovenEvent[] | null {
  return lastTurn;
}

export function clearLastTurn(): void {
  lastTurn = null;
}

function now(): string {
  return new Date().toISOString();
}

/** Runs one agent step; returns its text. On failure uses the scripted text and emits an error event. */
async function stepAgent(agent: Agent, key: ScriptKey, push: EmitFn): Promise<string> {
  let text: string;
  try {
    text = await agent.respond([{ role: 'user', content: encodeKey(key) }]);
  } catch {
    text = lookupScript(key);
    push({
      type: 'error',
      timestamp: now(),
      payload: { agentId: agent.name, message: 'LLM call failed; used scripted fallback' },
    });
  }
  push({ type: 'agent-message', timestamp: now(), payload: { agentId: agent.name, content: text } });
  return text;
}

/** Narrates Room 1 for a new game. Not stored for replay. */
export async function narrateStart(agents: GameAgents, emit: EmitFn = () => {}): Promise<CovenEvent[]> {
  const events: CovenEvent[] = [];
  const push: EmitFn = (e) => {
    events.push(e);
    emit(e);
  };
  await stepAgent(agents.gameMaster, { room: 1, agent: 'Game_Master', outcome: 'start' }, push);
  return events;
}

export async function runTurn(
  gameState: GameState,
  agents: GameAgents,
  answer: string,
  emit: EmitFn = () => {},
): Promise<{ events: CovenEvent[]; matched: boolean; vote: 'approve' | 'reject'; snapshot: GameStateSnapshot }> {
  const roomBefore = gameState.snapshot().currentRoom;
  // May throw EmptyAnswerError / GameCompleteError before anything is emitted.
  const { matched, snapshot } = gameState.submitAnswer(answer);
  const outcome = matched ? (snapshot.complete ? 'final' : 'correct') : 'incorrect';
  const vote = matched ? 'approve' : 'reject';

  const events: CovenEvent[] = [];
  const push: EmitFn = (e) => {
    events.push(e);
    emit(e);
  };

  await stepAgent(agents.gameMaster, { room: roomBefore, agent: 'Game_Master', outcome }, push);

  // Vote comes from the matcher result only; agent text is commentary.
  await stepAgent(agents.puzzleChecker, { room: roomBefore, agent: 'Puzzle_Checker', outcome }, push);
  push({ type: 'vote-cast', timestamp: now(), payload: { agentId: 'Puzzle_Checker', vote } });
  push({
    type: 'vote-result',
    timestamp: now(),
    payload: {
      agentId: 'Puzzle_Checker',
      decision: matched ? 'approved' : 'rejected',
      votes: [{ agentId: 'Puzzle_Checker', decision: vote }],
    },
  });

  if (!snapshot.complete) {
    await stepAgent(agents.ghost, { room: snapshot.currentRoom, agent: 'Ghost', outcome: 'start' }, push);
  }

  lastTurn = events;
  return { events, matched, vote, snapshot };
}
