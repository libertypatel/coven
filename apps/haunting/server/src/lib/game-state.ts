import { ROOMS } from './rooms';
import { matchAnswer } from './riddle-matcher';

export class EmptyAnswerError extends Error {
  constructor() {
    super('Answer cannot be empty');
    this.name = 'EmptyAnswerError';
  }
}

export class GameCompleteError extends Error {
  constructor() {
    super('The game is already complete');
    this.name = 'GameCompleteError';
  }
}

export interface GameStateSnapshot {
  currentRoom: 1 | 2 | 3;
  turnCount: number;
  solvedRooms: [boolean, boolean, boolean];
  complete: boolean;
}

export class GameState {
  private currentRoom: 1 | 2 | 3 = 1;
  private turnCount = 0;
  private solvedRooms: [boolean, boolean, boolean] = [false, false, false];
  private complete = false;

  snapshot(): GameStateSnapshot {
    return {
      currentRoom: this.currentRoom,
      turnCount: this.turnCount,
      solvedRooms: [...this.solvedRooms] as [boolean, boolean, boolean],
      complete: this.complete,
    };
  }

  /**
   * Single state-transition entry point.
   * Throws GameCompleteError once complete, EmptyAnswerError for blank input.
   */
  submitAnswer(answer: string): { matched: boolean; snapshot: GameStateSnapshot } {
    if (this.complete) throw new GameCompleteError();
    if (answer.trim() === '') throw new EmptyAnswerError();

    const room = ROOMS[this.currentRoom - 1];
    const matched = matchAnswer(answer, room.acceptedAnswers);
    this.turnCount += 1;

    if (matched) {
      this.solvedRooms[this.currentRoom - 1] = true;
      if (this.currentRoom === 3) {
        this.complete = true;
      } else {
        this.currentRoom = (this.currentRoom + 1) as 2 | 3;
      }
    }

    return { matched, snapshot: this.snapshot() };
  }
}
