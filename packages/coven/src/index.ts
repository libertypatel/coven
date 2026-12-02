// Core classes
export { Agent } from './agent';
export { LLMProvider } from './llm-provider';
export { MockProvider } from './mock-provider';
export { Coven } from './coven';

// Types
export type {
  Message,
  Vote,
  VoteResult,
  EventType,
  EventCallback,
  CovenEvent,
  AgentThinkingEvent,
  AgentMessageEvent,
  VoteCastEvent,
  VoteResultEvent,
  ErrorEvent,
  ChatProvider,
} from './types';

// Error classes
export { ConfigError, ApiError, NetworkError, QueueExhaustedError } from './errors';
