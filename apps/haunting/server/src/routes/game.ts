import { Router, Request, Response } from 'express';
import type { ChatProvider } from '@coven/coven';
import { GameState, EmptyAnswerError, GameCompleteError } from '../lib/game-state';
import { createAgents } from '../lib/agents';
import { runTurn, narrateStart, getLastTurn, clearLastTurn } from '../lib/turn';
import { sseManager, type SseManager } from '../lib/sse-manager';

export function createGameRouter(provider: ChatProvider, sse: SseManager = sseManager): Router {
  const router = Router();
  const agents = createAgents(provider);
  let gameState = new GameState();
  const emit = (event: unknown) => sse.broadcast(event);

  router.post('/start', async (_req: Request, res: Response) => {
    try {
      gameState = new GameState();
      clearLastTurn();
      const events = await narrateStart(agents, emit);
      res.json({ snapshot: gameState.snapshot(), events });
    } catch (err) {
      console.error('start failed:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  router.post('/answer', async (req: Request, res: Response) => {
    const answer = req.body?.answer;
    if (typeof answer !== 'string' || answer.trim() === '') {
      res.status(400).json({ error: 'Answer cannot be empty' });
      return;
    }
    try {
      const { events, matched, vote, snapshot } = await runTurn(gameState, agents, answer, emit);
      res.json({ matched, vote, snapshot, events });
    } catch (err) {
      if (err instanceof EmptyAnswerError) {
        res.status(400).json({ error: err.message });
      } else if (err instanceof GameCompleteError) {
        res.status(409).json({ error: err.message });
      } else {
        console.error('answer failed:', err);
        res.status(500).json({ error: 'Internal server error' });
      }
    }
  });

  router.get('/events', (_req: Request, res: Response) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write(': connected\n\n');
    sse.add(res);
  });

  router.get('/replay', (_req: Request, res: Response) => {
    const events = getLastTurn();
    if (!events) {
      res.status(404).json({ error: 'No turn to replay' });
      return;
    }
    res.json(events);
  });

  return router;
}
