import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { LLMProvider, MockProvider, type ChatProvider } from '@coven/coven';
import roomsRouter from './src/routes/rooms.js';

// Load environment variables from .env file
dotenv.config();

// Initialize Express app
const app = express();

// Determine which LLM provider to use based on environment variable
const LLM_API_KEY = process.env.LLM_API_KEY;
let providerName = 'MockProvider';
let provider: ChatProvider;

if (LLM_API_KEY) {
  // Use LLMProvider when API key is available
  // LLMProvider reads configuration from environment variables
  providerName = 'LLMProvider';
  provider = new LLMProvider();
} else {
  // Use MockProvider when API key is not set
  // Initialize with empty array (responses will be added per-exorcism)
  provider = new MockProvider([]);
}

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

// Start server and log startup information
app.listen(PORT, () => {
  console.log(`\n✨ Scanner Server started on port ${PORT}`);
  console.log(`📡 Using ${providerName} for LLM calls`);
  
  if (providerName === 'MockProvider') {
    console.log('💀 Running in demo mode without LLM API key\n');
  } else {
    const baseUrl = process.env.LLM_BASE_URL || 'https://api.openai.com/v1';
    const model = process.env.LLM_MODEL || 'gpt-4';
    console.log(`🤖 LLM Base URL: ${baseUrl}`);
    console.log(`📦 LLM Model: ${model}\n`);
  }
});

export default app;
export { provider };
