import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import type { ChatProvider } from '@coven/coven';
import { createGameRouter } from './src/routes/game';
import { initializeGameProvider } from './src/lib/provider-select';

dotenv.config({ quiet: true } as never);
dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true } as never);

export function createApp(provider: ChatProvider = initializeGameProvider()) {
  const app = express();
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN || '*',
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type'],
    })
  );
  app.use(express.json());

  app.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  app.use('/game', createGameRouter(provider));

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

export const PORT = 3002;

export function listen(app = createApp(), port = PORT) {
  return app.listen(port, () => {
    console.log(`Haunting Server started on port ${port}`);
  });
}

// Start unless imported by tests (Vitest sets VITEST).
if (!process.env.VITEST) {
  listen();
}
