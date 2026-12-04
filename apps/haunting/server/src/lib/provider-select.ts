import { LLMProvider, type ChatProvider } from '@coven/coven';
import { ScriptedProvider } from './scripted-provider';

/** LLMProvider when LLM_API_KEY is set (and config is complete), else ScriptedProvider. */
export function initializeGameProvider(): ChatProvider {
  if (process.env.LLM_API_KEY) {
    try {
      return new LLMProvider(); // reads LLM_BASE_URL, LLM_API_KEY, LLM_MODEL
    } catch (err) {
      console.warn('LLM config incomplete, using ScriptedProvider:', err instanceof Error ? err.message : String(err));
    }
  }
  return new ScriptedProvider();
}
