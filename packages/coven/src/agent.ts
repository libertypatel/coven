import { ChatProvider, Message } from './types';

/**
 * An agent with a name, role, and an LLM provider.
 * The role is used as the system prompt for every `respond()` call.
 */
export class Agent {
  public readonly name: string;
  public readonly role: string;
  private readonly provider: ChatProvider;

  constructor(name: string, role: string, provider: ChatProvider) {
    if (name.length < 1 || name.length > 256) {
      throw new Error(
        `Agent name must be between 1 and 256 characters (got ${name.length})`
      );
    }
    if (role.length < 1 || role.length > 2048) {
      throw new Error(
        `Agent role must be between 1 and 2048 characters (got ${role.length})`
      );
    }

    this.name = name;
    this.role = role;
    this.provider = provider;
  }

  /**
   * Calls the provider with the agent's role as the system prompt and the
   * provided messages as the conversation history.
   *
   * Throws if `messages` is empty.
   * Propagates any provider error without wrapping.
   */
  async respond(messages: Message[]): Promise<string> {
    if (messages.length === 0) {
      throw new Error('At least one message is required');
    }

    return this.provider.chat(this.role, messages);
  }
}
