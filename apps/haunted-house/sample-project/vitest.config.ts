import { defineConfig, configDefaults } from 'vitest/config';

export default defineConfig({
  test: {
    // Use json reporter when explicitly requested via --reporter=json
    // Default reporter is handled by vitest CLI
    globals: true,
    environment: 'node',
    // Exorcism Temp_Copy tests (dotfiles like src/__tests__/.utility3.<id>.temp.test.ts)
    // exist only while the server tests a proposed fix. Exclude them from normal runs
    // (npm test, GET /rooms) so a concurrent exorcism cannot add or break test files.
    // The server sets HH_TEMP_RUN=1 for its own targeted run.
    exclude: process.env.HH_TEMP_RUN === '1' ? configDefaults.exclude : [...configDefaults.exclude, '**/.*.temp.test.ts'],
  },
});
