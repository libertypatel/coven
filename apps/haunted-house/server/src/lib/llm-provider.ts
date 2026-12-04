import { LLMProvider, MockProvider, ChatProvider } from '@coven/coven';

/**
 * Singleton provider instance selected at startup based on environment variables.
 * - If `LLM_API_KEY` is set: uses LLMProvider (real LLM calls)
 * - If `LLM_API_KEY` is not set: uses MockProvider (scripted responses)
 */
let provider: ChatProvider | undefined;

function describeBaseUrl(raw: string | undefined): string {
  try {
    const u = new URL(raw ?? '');
    return `${u.origin}${u.pathname === '/' ? '' : u.pathname}`;
  } catch {
    return '(unparseable)';
  }
}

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
      // Never log the API key: only the model and the base URL origin/path.
      console.log(
        `Using LLMProvider for LLM calls (model: ${process.env.LLM_MODEL}, base URL: ${describeBaseUrl(process.env.LLM_BASE_URL)})`
      );
    } catch (error) {
      // LLMProvider requires LLM_BASE_URL and LLM_MODEL in addition to LLM_API_KEY.
      // Fall back to MockProvider and say so; the error message names only missing variables.
      console.warn('Failed to initialize LLMProvider:', error instanceof Error ? error.message : String(error));
      provider = new MockProvider([]);
      console.log('Using MockProvider for LLM calls (LLM_API_KEY is set but the LLM configuration is incomplete; fell back to demo mode)');
    }
  } else {
    provider = new MockProvider([]);
    console.log('Using MockProvider for LLM calls (no LLM_API_KEY set; demo mode)');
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

/**
 * Resets the singleton provider instance to undefined.
 * Intended for use in tests only — allows testing the uninitialized state.
 */
export function resetLLMProvider(): void {
  provider = undefined;
}
