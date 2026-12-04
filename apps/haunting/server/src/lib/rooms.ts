export interface Room {
  id: 1 | 2 | 3;
  description: string;
  riddle: string;
  acceptedAnswers: string[];
}

export const ROOMS: readonly [Room, Room, Room] = [
  {
    id: 1,
    description:
      'You wake in a dusty foyer. Candles gutter along the walls and the front door is sealed with cold iron.',
    riddle: 'I speak without a mouth and answer without ears. I have no body, but I come alive with wind. What am I?',
    acceptedAnswers: ['echo', 'an echo', 'the echo'],
  },
  {
    id: 2,
    description:
      'The library is silent. Books hang in the air, and a faded portrait watches you with hollow eyes.',
    riddle: 'The more of me you take, the more you leave behind. What am I?',
    acceptedAnswers: ['footsteps', 'steps', 'footstep', 'your footsteps'],
  },
  {
    id: 3,
    description:
      'The cellar is lit by a pale green glow. A rusted gate stands before the last stairway to the night air.',
    riddle: 'What walks on four legs at dawn, two at noon, and three at dusk?',
    acceptedAnswers: ['man', 'a man', 'human', 'a human', 'person', 'a person'],
  },
];
