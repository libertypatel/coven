import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { GameState } from './game-state';
import { ROOMS } from './rooms';
import { matchAnswer } from './riddle-matcher';

// Feature: the-haunting, Property 2: Room advances if and only if the answer matches
describe('Property 2: room advances iff answer matches', () => {
  /** Non-empty-after-trim answers: either an accepted answer from any room or arbitrary text. */
  const answerArb = fc
    .oneof(
      fc.constantFrom(...ROOMS.flatMap((r) => r.acceptedAnswers)),
      fc.string({ minLength: 1, maxLength: 20 }),
    )
    .filter((s) => s.trim() !== '');

  /** Number of rooms already solved (0..2) so the game is still in progress. */
  const solvedCountArb = fc.integer({ min: 0, max: 2 });

  /**
   * **Validates: Requirements 2.2, 2.3**
   */
  it('advances by exactly one room when matched, otherwise stays', () => {
    fc.assert(
      fc.property(solvedCountArb, answerArb, (solved, answer) => {
        const state = new GameState();
        for (let i = 0; i < solved; i++) {
          state.submitAnswer(ROOMS[i].acceptedAnswers[0]);
        }
        const before = state.snapshot().currentRoom;
        const expected = matchAnswer(answer, ROOMS[before - 1].acceptedAnswers);

        const { matched, snapshot } = state.submitAnswer(answer);

        expect(matched).toBe(expected);
        if (expected) {
          expect(snapshot.currentRoom).toBe(before === 3 ? 3 : before + 1);
          expect(snapshot.complete).toBe(before === 3);
        } else {
          expect(snapshot.currentRoom).toBe(before);
          expect(snapshot.complete).toBe(false);
        }
      }),
      { numRuns: 100 },
    );
  });
});
