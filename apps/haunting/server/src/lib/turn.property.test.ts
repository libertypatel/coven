import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import type { ChatProvider } from '@coven/coven';
import { createAgents } from './agents';
import { GameState } from './game-state';
import { matchAnswer } from './riddle-matcher';
import { ROOMS } from './rooms';
import { runTurn } from './turn';

/** Provider that ignores the prompt and returns arbitrary text. */
class FixedProvider implements ChatProvider {
  constructor(private readonly text: string) {}
  async chat(): Promise<string> {
    return this.text;
  }
}

/** Provider that always throws, forcing the scripted fallback. */
class ThrowingProvider implements ChatProvider {
  async chat(): Promise<string> {
    throw new Error('boom');
  }
}

function stateAtRoom(room: 1 | 2 | 3): GameState {
  const gs = new GameState();
  for (let i = 0; i < room - 1; i++) gs.submitAnswer(ROOMS[i].acceptedAnswers[0]);
  return gs;
}

const roomArb = fc.constantFrom<1 | 2 | 3>(1, 2, 3);
const answerArb = fc.oneof(
  fc.string({ minLength: 1 }),
  fc.constantFrom(...ROOMS.flatMap((r) => r.acceptedAnswers)),
  fc.constantFrom(...ROOMS.flatMap((r) => r.acceptedAnswers)).map((a) => `  ${a.toUpperCase()} `),
).filter((a) => a.trim() !== '');

describe('Feature: the-haunting, Property 5: vote tracks Riddle_Matcher result', () => {
  /**
   * **Validates: Requirements 3.1, 7.6**
   */
  it('vote is approve iff matchAnswer is true, whatever text the provider returns', async () => {
    await fc.assert(
      fc.asyncProperty(roomArb, answerArb, fc.string(), async (room, answer, providerText) => {
        const gs = stateAtRoom(room);
        const expected = matchAnswer(answer, ROOMS[room - 1].acceptedAnswers);
        const agents = createAgents(new FixedProvider(providerText));
        const { vote, matched, events } = await runTurn(gs, agents, answer);

        expect(matched).toBe(expected);
        expect(vote).toBe(expected ? 'approve' : 'reject');
        const cast = events.find((e) => e.type === 'vote-cast') as any;
        expect(cast.payload.vote).toBe(vote);
      }),
      { numRuns: 100 },
    );
  });

  it('wrong answer is rejected even when the provider says "APPROVE"', async () => {
    const gs = new GameState();
    const agents = createAgents(new FixedProvider('APPROVE'));
    const { vote, snapshot } = await runTurn(gs, agents, 'definitely wrong');
    expect(vote).toBe('reject');
    expect(snapshot.currentRoom).toBe(1);
  });

  it('correct answer is approved even when the provider says "REJECT"', async () => {
    const agents = createAgents(new FixedProvider('REJECT'));
    const { vote } = await runTurn(new GameState(), agents, 'echo');
    expect(vote).toBe('approve');
  });

  it('vote still tracks the matcher when the provider throws', async () => {
    const agents = createAgents(new ThrowingProvider());
    const wrong = await runTurn(new GameState(), agents, 'nope');
    const right = await runTurn(new GameState(), agents, 'Echo');
    expect(wrong.vote).toBe('reject');
    expect(right.vote).toBe('approve');
  });
});
