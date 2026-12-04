import type { ChatProvider, Message } from '@coven/coven';
import { ROOMS, type Room } from './rooms';

export type RoomId = 1 | 2 | 3;
export type AgentId = 'Game_Master' | 'Ghost' | 'Puzzle_Checker';
export type Outcome = 'start' | 'correct' | 'incorrect' | 'final';

export interface ScriptKey {
  room: RoomId;
  agent: AgentId;
  outcome: Outcome;
}

const ROOM_IDS: RoomId[] = [1, 2, 3];
const AGENTS: AgentId[] = ['Game_Master', 'Ghost', 'Puzzle_Checker'];
const OUTCOMES: Outcome[] = ['start', 'correct', 'incorrect', 'final'];

const HINTS: Record<RoomId, string> = {
  1: 'The ghost whispers: "Shout into an empty hall and listen..."',
  2: 'The ghost whispers: "Walk away and see what you leave behind..."',
  3: 'The ghost whispers: "Think of a life from morning to evening..."',
};

export function encodeKey(k: ScriptKey): string {
  return `${k.room}:${k.agent}:${k.outcome}`;
}

function scriptText(k: ScriptKey): string {
  const room = ROOMS[k.room - 1];
  switch (k.agent) {
    case 'Game_Master':
      if (k.outcome === 'start') return `${room.description} ${room.riddle}`;
      if (k.outcome === 'correct') {
        const next = (ROOMS as readonly Room[])[k.room];
        const intro = `The spirits stir. Room ${k.room} gives way and the next door creaks open.`;
        return next ? `${intro} ${next.description} ${next.riddle}` : intro;
      }
      if (k.outcome === 'final') return 'The gate swings wide. You stumble into the night air. You have escaped the haunting!';
      return 'Nothing happens. The room stays sealed, and the shadows seem to laugh.';
    case 'Ghost':
      return HINTS[k.room];
    case 'Puzzle_Checker':
      return k.outcome === 'correct' || k.outcome === 'final'
        ? 'The checker nods: that answer rings true.'
        : k.outcome === 'incorrect'
          ? 'The checker frowns: that answer is wrong.'
          : 'The checker studies the riddle in silence.';
  }
}

/** Builds the full (room, agent, outcome) table. Every key is present. */
export function buildScript(): Map<string, string> {
  const map = new Map<string, string>();
  for (const room of ROOM_IDS)
    for (const agent of AGENTS)
      for (const outcome of OUTCOMES) {
        const key = { room, agent, outcome };
        map.set(encodeKey(key), scriptText(key));
      }
  return map;
}

const DEFAULT_SCRIPT = buildScript();

/** Returns the scripted text for a key. Never throws for valid keys. */
export function lookupScript(key: ScriptKey): string {
  return DEFAULT_SCRIPT.get(encodeKey(key)) as string;
}

/**
 * Non-exhausting ChatProvider: the last message's content is the encoded key
 * (see encodeKey); the same key always returns the same text.
 */
export class ScriptedProvider implements ChatProvider {
  constructor(private readonly script: Map<string, string> = DEFAULT_SCRIPT) {}

  async chat(_systemPrompt: string, messages: Message[]): Promise<string> {
    const key = messages[messages.length - 1]?.content ?? '';
    const text = this.script.get(key);
    if (text === undefined) throw new Error(`ScriptedProvider has no entry for ${key}`);
    return text;
  }
}
