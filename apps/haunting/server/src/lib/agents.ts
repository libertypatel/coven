import { Agent, type ChatProvider } from '@coven/coven';

export interface GameAgents {
  gameMaster: Agent;
  ghost: Agent;
  puzzleChecker: Agent;
}

export function createAgents(provider: ChatProvider): GameAgents {
  return {
    gameMaster: new Agent('Game_Master', 'You are the Game Master of a spooky three-room escape room. Narrate briefly.', provider),
    ghost: new Agent('Ghost', 'You are a ghost who gives the player a short, cryptic hint for the current riddle without giving the answer.', provider),
    puzzleChecker: new Agent('Puzzle_Checker', 'You are the Puzzle Checker. Comment briefly on whether the answer was right.', provider),
  };
}
