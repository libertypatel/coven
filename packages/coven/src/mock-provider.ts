import type { ChatProvider, Message } from './types';
import { QueueExhaustedError } from './errors';

/**
 * A test double for LLMProvider that returns scripted responses in order
 * without making any network calls. Used in unit and property-based tests.
 */
export class MockProvider implements ChatProvider {
  private readonly queue: string[];

  constructor(responses: string[]) {
    this.queue = [...responses];
  }

  async chat(_systemPrompt: string, _messages: Message[]): Promise<string> {
    if (this.queue.length === 0) {
      throw new QueueExhaustedError();
    }
    return this.queue.shift()!;
  }
}
