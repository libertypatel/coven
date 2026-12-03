import { LLMProvider, MockProvider, ChatProvider } from '@coven/coven';

/**
 * Singleton provider instance selected at startup based on environment variables.
 * - If `LLM_API_KEY` is set: uses LLMProvider (real LLM calls)
 * - If `LLM_API_KEY` is not set: uses MockProvider (scripted responses)
 */
let provider: ChatProvider;

/**
 * Initializes the LLM provider based on environment variables and logs the selection.
 * This function should be called once at server startup.
 *
 * @returns The selected ChatProvider (LLMProvider or MockProvider)
 */
export function initializeLLMProvider(): ChatProvider {
  const hasApiKey = process.env.LLM_API_KEY !== undefined && process.env.LLM_API_KEY !== '';

  if (hasApiKey) {
    try {
      provider = new LLMProvider();
      console.log('Using LLMProvider for LLM calls');
    } catch (error) {
      // LLMProvider requires LLM_BASE_URL and LLM_MODEL in addition to LLM_API_KEY
      // If initialization fails, log the error and fall back to MockProvider
      console.warn('Failed to initialize LLMProvider:', error instanceof Error ? error.message : String(error));
      console.log('Using MockProvider for LLM calls');
      provider = new MockProvider([]);
    }
  } else {
    provider = new MockProvider([]);
    console.log('Using MockProvider for LLM calls');
  }

  return provider;
}

/**
 * Returns the singleton LLM provider instance.
 * Must be called after initializeLLMProvider() has been called.
 *
 * @returns The selected ChatProvider
 * @throws Error if called before initialization
 */
export function getLLMProvider(): ChatProvider {
  if (!provider) {
    throw new Error('LLM provider not initialized. Call initializeLLMProvider() first.');
  }
  return provider;
}
