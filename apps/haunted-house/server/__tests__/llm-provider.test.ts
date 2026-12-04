import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { initializeLLMProvider, getLLMProvider, resetLLMProvider } from '../src/lib/llm-provider';
import { LLMProvider, MockProvider, ChatProvider } from '@coven/coven';

// Store original environment variables
const originalEnv = { ...process.env };

describe('LLM Provider Selection', () => {
  beforeEach(() => {
    // Reset singleton state so each test starts with an uninitialized provider
    resetLLMProvider();
    // Reset environment to original
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    // Restore original environment
    process.env = { ...originalEnv };
    resetLLMProvider();
  });

  describe('initializeLLMProvider', () => {
    it('should return MockProvider when LLM_API_KEY is not set', async () => {
      delete process.env.LLM_API_KEY;

      const provider = initializeLLMProvider();

      expect(provider).toBeInstanceOf(MockProvider);
    });

    it('should return MockProvider when LLM_API_KEY is empty string', async () => {
      process.env.LLM_API_KEY = '';

      const provider = initializeLLMProvider();

      expect(provider).toBeInstanceOf(MockProvider);
    });

    it('should return LLMProvider when LLM_API_KEY is set with other required vars', async () => {
      process.env.LLM_API_KEY = 'test-key-12345';
      process.env.LLM_BASE_URL = 'https://api.example.com';
      process.env.LLM_MODEL = 'gpt-4';

      const provider = initializeLLMProvider();

      expect(provider).toBeInstanceOf(LLMProvider);
    });

    it('should log message indicating MockProvider usage when no API key', () => {
      delete process.env.LLM_API_KEY;

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      initializeLLMProvider();

      expect(consoleSpy).toHaveBeenCalledWith(expect.stringMatching(/^Using MockProvider for LLM calls/));

      consoleSpy.mockRestore();
    });

    it('should log message indicating LLMProvider usage when API key is set', () => {
      process.env.LLM_API_KEY = 'test-key-12345';
      process.env.LLM_BASE_URL = 'https://api.example.com';
      process.env.LLM_MODEL = 'gpt-4';

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      initializeLLMProvider();

      expect(consoleSpy).toHaveBeenCalledWith(expect.stringMatching(/^Using LLMProvider for LLM calls/));

      consoleSpy.mockRestore();
    });

    it('should fall back to MockProvider if LLMProvider initialization fails', () => {
      // Set LLM_API_KEY but not the other required variables, causing LLMProvider to fail
      process.env.LLM_API_KEY = 'test-key';
      delete process.env.LLM_BASE_URL;
      delete process.env.LLM_MODEL;

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const provider = initializeLLMProvider();

      expect(provider).toBeInstanceOf(MockProvider);
      expect(warnSpy).toHaveBeenCalled();
      expect(consoleSpy).toHaveBeenCalledWith(expect.stringMatching(/^Using MockProvider for LLM calls/));

      consoleSpy.mockRestore();
      warnSpy.mockRestore();
    });

    it('should log warning message when LLMProvider initialization fails', () => {
      process.env.LLM_API_KEY = 'test-key';
      delete process.env.LLM_BASE_URL;
      delete process.env.LLM_MODEL;

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      initializeLLMProvider();

      expect(warnSpy).toHaveBeenCalledWith(
        'Failed to initialize LLMProvider:',
        expect.any(String)
      );

      warnSpy.mockRestore();
    });
  });

  describe('startup log output', () => {
    it('logs exactly one provider line, without the API key, with model and base URL', () => {
      process.env.LLM_API_KEY = 'super-secret-key';
      process.env.LLM_BASE_URL = 'https://api.example.com/v1';
      process.env.LLM_MODEL = 'my-model';
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      initializeLLMProvider();
      const lines = [...logSpy.mock.calls, ...warnSpy.mock.calls].map((c) => c.join(' '));
      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain('Using LLMProvider for LLM calls');
      expect(lines[0]).toContain('my-model');
      expect(lines[0]).toContain('https://api.example.com/v1');
      expect(lines.join('\n')).not.toContain('super-secret-key');
      logSpy.mockRestore();
      warnSpy.mockRestore();
    });

    it('does not claim LLMProvider and does not leak the key when config is incomplete', () => {
      process.env.LLM_API_KEY = 'super-secret-key';
      delete process.env.LLM_BASE_URL;
      process.env.LLM_MODEL = 'my-model';
      const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      initializeLLMProvider();
      const out = [...logSpy.mock.calls, ...warnSpy.mock.calls].map((c) => c.join(' ')).join('\n');
      expect(out).not.toContain('Using LLMProvider');
      expect(out).toContain('LLM_BASE_URL');
      expect(out).toContain('Using MockProvider');
      expect(out).not.toContain('super-secret-key');
      logSpy.mockRestore();
      warnSpy.mockRestore();
    });
  });

  describe('getLLMProvider', () => {
    it('should throw error if called before initialization', () => {
      // Module is freshly imported, so provider should not be initialized
      expect(() => {
        getLLMProvider();
      }).toThrow('LLM provider not initialized. Call initializeLLMProvider() first.');
    });

    it('should return the same provider instance after initialization', () => {
      delete process.env.LLM_API_KEY;

      const provider1 = initializeLLMProvider();
      const provider2 = getLLMProvider();

      expect(provider1).toBe(provider2);
    });

    it('should return MockProvider instance after initialization without API key', () => {
      delete process.env.LLM_API_KEY;

      initializeLLMProvider();
      const provider = getLLMProvider();

      expect(provider).toBeInstanceOf(MockProvider);
    });

    it('should return LLMProvider instance after initialization with API key', () => {
      process.env.LLM_API_KEY = 'test-key-12345';
      process.env.LLM_BASE_URL = 'https://api.example.com';
      process.env.LLM_MODEL = 'gpt-4';

      initializeLLMProvider();
      const provider = getLLMProvider();

      expect(provider).toBeInstanceOf(LLMProvider);
    });
  });

  describe('Provider behavior with MockProvider', () => {
    it('should allow chat calls on MockProvider', async () => {
      delete process.env.LLM_API_KEY;

      const provider = initializeLLMProvider() as MockProvider;

      // MockProvider is initialized with empty responses, so it should throw QueueExhaustedError
      // when trying to chat. This is expected behavior.
      await expect(async () => {
        await provider.chat('system prompt', []);
      }).rejects.toThrow();
    });
  });

  describe('Provider selection with environment combinations', () => {
    it('should use MockProvider when only LLM_API_KEY is set without other vars', () => {
      process.env.LLM_API_KEY = 'test-key';
      delete process.env.LLM_BASE_URL;
      delete process.env.LLM_MODEL;

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      const provider = initializeLLMProvider();

      expect(provider).toBeInstanceOf(MockProvider);
      expect(consoleSpy).toHaveBeenCalledWith(expect.stringMatching(/^Using MockProvider for LLM calls/));

      consoleSpy.mockRestore();
    });

    it('should use LLMProvider when all required env vars are set', () => {
      process.env.LLM_API_KEY = 'valid-key';
      process.env.LLM_BASE_URL = 'https://api.openai.com/v1';
      process.env.LLM_MODEL = 'gpt-4-turbo';

      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      const provider = initializeLLMProvider();

      expect(provider).toBeInstanceOf(LLMProvider);
      expect(consoleSpy).toHaveBeenCalledWith(expect.stringMatching(/^Using LLMProvider for LLM calls/));

      consoleSpy.mockRestore();
    });

    it('should use MockProvider when LLM_API_KEY has only whitespace', () => {
      process.env.LLM_API_KEY = '   ';

      const provider = initializeLLMProvider();

      // "   " is truthy but we're checking for empty string, so this will try LLMProvider
      // which will fail and fall back to MockProvider
      expect(provider).toBeInstanceOf(MockProvider);
    });
  });

  describe('Multiple initialization calls', () => {
    it('should allow reinitializing provider', () => {
      delete process.env.LLM_API_KEY;

      const provider1 = initializeLLMProvider();
      expect(provider1).toBeInstanceOf(MockProvider);

      process.env.LLM_API_KEY = 'test-key';
      process.env.LLM_BASE_URL = 'https://api.example.com';
      process.env.LLM_MODEL = 'gpt-4';

      const provider2 = initializeLLMProvider();
      expect(provider2).toBeInstanceOf(LLMProvider);

      // Both should be retrievable via getLLMProvider
      const current = getLLMProvider();
      expect(current).toBe(provider2);
    });
  });
});
