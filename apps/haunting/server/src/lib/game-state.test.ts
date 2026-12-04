import { describe, it, expect } from 'vitest';
import { GameState, EmptyAnswerError, GameCompleteError } from './game-state';

describe('GameState', () => {
  it('starts in room 1 with no turns, nothing solved, not complete', () => {
    expect(new GameState().snapshot()).toEqual({
      currentRoom: 1,
      turnCount: 0,
      solvedRooms: [false, false, false],
      complete: false,
    });
  });

  it('advances the room on a correct answer', () => {
    const gs = new GameState();
    const { matched, snapshot } = gs.submitAnswer('Echo');
    expect(matched).toBe(true);
    expect(snapshot.currentRoom).toBe(2);
    expect(snapshot.solvedRooms).toEqual([true, false, false]);
    expect(snapshot.turnCount).toBe(1);
  });

  it('does not advance on a wrong answer but counts the turn', () => {
    const gs = new GameState();
    const { matched, snapshot } = gs.submitAnswer('wrong');
    expect(matched).toBe(false);
    expect(snapshot.currentRoom).toBe(1);
    expect(snapshot.turnCount).toBe(1);
  });

  it('allows unlimited attempts in a room', () => {
    const gs = new GameState();
    for (let i = 0; i < 100; i++) gs.submitAnswer(`wrong ${i}`);
    const snap = gs.snapshot();
    expect(snap.currentRoom).toBe(1);
    expect(snap.turnCount).toBe(100);
    expect(snap.complete).toBe(false);
  });

  it('completes after solving room 3 and rejects further answers', () => {
    const gs = new GameState();
    gs.submitAnswer('echo');
    gs.submitAnswer('footsteps');
    const { snapshot } = gs.submitAnswer('man');
    expect(snapshot.complete).toBe(true);
    expect(snapshot.solvedRooms).toEqual([true, true, true]);
    expect(snapshot.turnCount).toBe(3);
    expect(() => gs.submitAnswer('echo')).toThrow(GameCompleteError);
    expect(gs.snapshot()).toEqual(snapshot);
  });

  it('rejects empty answers without changing the turn count', () => {
    const gs = new GameState();
    expect(() => gs.submitAnswer('   ')).toThrow(EmptyAnswerError);
    expect(gs.snapshot().turnCount).toBe(0);
  });
});
