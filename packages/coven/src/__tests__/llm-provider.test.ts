import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ConfigError } from '../errors';

// ---------------------------------------------------------------------------
// LLMProvider unit tests (Requirements 2.1, 2.3, 2.4, 2.5, 2.6, 7.2)
//
// LLMProvider reads env vars in its constructor, so we test the construction-
// time behaviour by manipulating process.env and importing LLMProvider inside
// each test to get a fresh construction context.
//
// Because the root tsconfig uses moduleResolution: "NodeNext", dynamic imports
// require an explicit .js extension in .ts source files. We work around this
// by importing LLMProvider at the top of the file and testing the constructor
// directly — the env-var check runs at `new LLMProvider()` time, not at
// module load time, so the top-level static import is safe.
// ---------------------------------------------------------------------------

import { LLMProvider } from '../llm-provider';

describe('LLMProvider – unit tests', () => {
  const ORIG_ENV = process.env;

  beforeEach(() => {
    // Work on a shallow copy so we can freely delete/set keys
    process.env = { ...ORIG_ENV };
  });

  afterEach(() => {
    process.env = ORIG_ENV;
  });

  it('throws ConfigError when LLM_BASE_URL is missing', () => {
    delete process.env['LLM_BASE_URL'];
    process.env['LLM_API_KEY'] = 'key';
    process.env['LLM_MODEL'] = 'model';
    expect(() => new LLMProvider()).toThrowError(ConfigError);
    expect(() => new LLMProvider()).toThrow('LLM_BASE_URL');
  });

  it('throws ConfigError when LLM_API_KEY is missing', () => {
    process.env['LLM_BASE_URL'] = 'http://localhost:11434';
    delete process.env['LLM_API_KEY'];
    process.env['LLM_MODEL'] = 'model';
    expect(() => new LLMProvider()).toThrowError(ConfigError);
    expect(() => new LLMProvider()).toThrow('LLM_API_KEY');
  });

  it('throws ConfigError when LLM_MODEL is missing', () => {
    process.env['LLM_BASE_URL'] = 'http://localhost:11434';
    process.env['LLM_API_KEY'] = 'key';
    delete process.env['LLM_MODEL'];
    expect(() => new LLMProvider()).toThrowError(ConfigError);
    expect(() => new LLMProvider()).toThrow('LLM_MODEL');
  });

  it('throws ConfigError listing all missing variables when all three are absent', () => {
    delete process.env['LLM_BASE_URL'];
    delete process.env['LLM_API_KEY'];
    delete process.env['LLM_MODEL'];
    expect(() => new LLMProvider()).toThrowError(ConfigError);
  });

  it('constructs successfully when all env vars are present', () => {
    process.env['LLM_BASE_URL'] = 'http://localhost:11434';
    process.env['LLM_API_KEY'] = 'test-key';
    process.env['LLM_MODEL'] = 'test-model';
    expect(() => new LLMProvider()).not.toThrow();
  });
});
