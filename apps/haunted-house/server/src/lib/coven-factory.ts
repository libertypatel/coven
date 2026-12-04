import { Agent, Coven, MockProvider } from '@coven/coven';
import type { ChatProvider } from '@coven/coven';
import { getLLMProvider } from './llm-provider.js';
import { getMockResponses } from './mock-responses.js';

/** Role instructions for the three exorcism agents. */
const DIAGNOSER_ROLE =
  'You are a debugging expert. Analyze the provided source file and identify the logical bug it contains. Explain the error clearly.';

const FIXER_ROLE =
  'You are a code fixer. You will receive a source file with a logical bug. Return the complete corrected file content with the bug fixed and no other changes.';

const VERIFIER_ROLE =
  'You are a test verifier. You will vote on whether a proposed fix is valid. Respond with "approve" if the fix is correct, or "reject" if it is not.';

/**
 * Constructs a Coven instance ready to run the exorcism workflow for the
 * given source filename.
 *
 * - If the current provider is a MockProvider and the filename is one of the
 *   three planted-bug files, a fresh MockProvider pre-loaded with scripted
 *   responses is used instead of the empty singleton, ensuring the demo
 *   works without an LLM API key.
 * - If the current provider is an LLMProvider (or a MockProvider for a file
 *   with no scripted responses), the singleton provider is used as-is.
 *
 * The returned Coven has three agents (Diagnoser, Fixer, Verifier) and an
 * initial task set to the full text of the source file.
 *
 * @param filename  - basename of the source file, e.g. "utility3.ts"
 * @param sourceCode - full text content of the source file
 */
export function createCoven(filename: string, sourceCode: string): Coven {
  const singleton = getLLMProvider();

  let provider: ChatProvider;

  if (singleton instanceof MockProvider) {
    // Load scripted responses for this file, if available.
    const queue = getMockResponses(filename);
    if (queue) {
      // Create a fresh MockProvider with the scripted response queue so
      // the exorcism workflow produces predictable, demo-ready output.
      provider = new MockProvider(queue);
    } else {
      // No scripted responses for this file; fall back to the singleton
      // (which will exhaust its queue and throw, but that is acceptable
      // for files that are not planted-bug targets).
      provider = singleton;
    }
  } else {
    // Real LLM provider — use the singleton directly.
    provider = singleton;
  }

  const agents: Agent[] = [
    new Agent('Diagnoser', DIAGNOSER_ROLE, provider),
    new Agent('Fixer', FIXER_ROLE, provider),
    new Agent('Verifier', VERIFIER_ROLE, provider),
  ];

  return new Coven(agents, sourceCode);
}
