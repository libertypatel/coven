// Core message type used in shared memory and agent conversations
export interface Message {
  role: string;
  content: string;
}

// Individual vote cast by an agent
export interface Vote {
  agentId: string;
  decision: 'approve' | 'reject';
}

// Outcome of a voting round
export interface VoteResult {
  decision: 'approved' | 'rejected';
  votes: Vote[];
}

// Discriminant strings for all event types
export type EventType =
  | 'agent-thinking'
  | 'agent-message'
  | 'vote-cast'
  | 'vote-result'
  | 'error';

// Base payload included in every event
interface BasePayload {
  agentId: string;
}

// Base fields shared by all events
interface BaseEvent {
  type: EventType;
  timestamp: string; // ISO 8601
  payload: BasePayload;
}

export interface AgentThinkingEvent extends BaseEvent {
  type: 'agent-thinking';
  payload: BasePayload;
}

export interface AgentMessageEvent extends BaseEvent {
  type: 'agent-message';
  payload: BasePayload & { content: string };
}

export interface VoteCastEvent extends BaseEvent {
  type: 'vote-cast';
  payload: BasePayload & { vote: 'approve' | 'reject' };
}

export interface VoteResultEvent extends BaseEvent {
  type: 'vote-result';
  payload: BasePayload & { decision: 'approved' | 'rejected'; votes: Vote[] };
}

export interface ErrorEvent extends BaseEvent {
  type: 'error';
  payload: BasePayload & { message: string };
}

// Discriminated union of all event types
export type CovenEvent =
  | AgentThinkingEvent
  | AgentMessageEvent
  | VoteCastEvent
  | VoteResultEvent
  | ErrorEvent;

// Callback signature for event subscriptions
export type EventCallback = (event: CovenEvent) => void;

// Interface implemented by both LLMProvider and MockProvider
export interface ChatProvider {
  chat(systemPrompt: string, messages: Message[]): Promise<string>;
}
