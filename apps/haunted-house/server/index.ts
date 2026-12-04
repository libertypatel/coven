import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import type { ChatProvider } from '@coven/coven';
import roomsRouter from './src/routes/rooms.js';
import exorciseRouter from './src/routes/exorcise.js';
import { initializeLLMProvider } from './src/lib/llm-provider.js';

// Load environment variables from .env file
// Looks in the current directory first, then in apps/haunted-house/.env
// (dotenv never overrides variables that are already set).
dotenv.config({ quiet: true });
dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });

// Initialize Express app
const app = express();

// Select the LLM provider (LLMProvider if LLM_API_KEY is set, else MockProvider)
// register it as the singleton used by the exorcism workflow, and log the choice once.
const provider: ChatProvider = initializeLLMProvider();

// Configure CORS middleware
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || '*',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Parse JSON request bodies
app.use(express.json());

// SSE default headers middleware - applies to all responses
app.use((req: Request, res: Response, next: NextFunction) => {
  // Set SSE-related headers as defaults (can be overridden per route)
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  next();
});

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

// Rooms endpoint
app.use('/rooms', roomsRouter);

// Exorcise endpoint
app.use('/exorcise', exorciseRouter);

// 404 handler for undefined routes
app.use((req: Request, res: Response) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Determine port from environment or use default
const PORT = parseInt(process.env.SCANNER_PORT || '3001', 10);

// Start server. The provider selection is logged once by initializeLLMProvider().
app.listen(PORT, () => {
  console.log(`Scanner Server started on port ${PORT}`);
});

export default app;
export { provider };
