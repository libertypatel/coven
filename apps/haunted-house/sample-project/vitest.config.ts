import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Use json reporter when explicitly requested via --reporter=json
    // Default reporter is handled by vitest CLI
    globals: true,
    environment: 'node',
  },
});
