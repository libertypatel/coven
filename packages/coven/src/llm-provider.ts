import OpenAI, { APIConnectionError, APIConnectionTimeoutError, APIError } from 'openai';
import { ChatProvider, Message } from './types';
import { ApiError, ConfigError, NetworkError } from './errors';

/**
 * Routes chat completion requests to any OpenAI-compatible API.
 * Configuration is read from environment variables at construction time.
 *
 * Required env vars:
 *   LLM_BASE_URL  — base URL of the OpenAI-compatible endpoint
 *   LLM_API_KEY   — API key for authentication
 *   LLM_MODEL     — model identifier to use for all requests
 *
 * Throws `ConfigError` immediately if any variable is absent.
 */
export class LLMProvider implements ChatProvider {
  private readonly client: OpenAI;
  private readonly model: string;

  constructor() {
    const baseURL = process.env['LLM_BASE_URL'];
    const apiKey = process.env['LLM_API_KEY'];
    const model = process.env['LLM_MODEL'];

    const missing: string[] = [];
    if (!baseURL) missing.push('LLM_BASE_URL');
    if (!apiKey) missing.push('LLM_API_KEY');
    if (!model) missing.push('LLM_MODEL');

    if (missing.length > 0) {
      throw new ConfigError(
        `Missing required environment variable${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}`
      );
    }

    this.model = model!;
    this.client = new OpenAI({
      baseURL: baseURL!,
      apiKey: apiKey!,
      timeout: 30_000,
    });
  }

  /**
   * Sends a chat completion request using the configured model.
   *
   * @param systemPrompt - prepended as a `system` role message
   * @param messages     - the conversation history to include
   * @returns the text content of the first response choice
   * @throws `ApiError`     on HTTP 4xx / 5xx responses
   * @throws `NetworkError` on timeout or connection failure
   */
  async chat(systemPrompt: string, messages: Message[]): Promise<string> {
    try {
      const response = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages.map((m) => ({ role: m.role as 'user' | 'assistant' | 'system', content: m.content })),
        ],
      });

      return response.choices[0].message.content ?? '';
    } catch (err) {
      // Connection timeout or network failure
      if (err instanceof APIConnectionTimeoutError || err instanceof APIConnectionError) {
        throw new NetworkError(err.message);
      }

      // HTTP 4xx / 5xx — APIError carries a numeric .status when present
      if (err instanceof APIError && typeof err.status === 'number') {
        const body = err.error ? JSON.stringify(err.error) : err.message;
        throw new ApiError(err.status, body);
      }

      // Re-throw anything unexpected
      throw err;
    }
  }
}
