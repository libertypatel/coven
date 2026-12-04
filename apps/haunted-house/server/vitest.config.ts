import { defineConfig } from 'vitest/config';

// The integration suite (__tests__/integration) starts the real Scanner Server
// and mutates the real sample-project files. It shares Temp_Copy filenames with
// temp-copy.test.ts's end-to-end case, so it must not run in parallel with the
// unit suite. Run it on its own with `npm run test:integration`
// (HH_INTEGRATION=1), which includes only the integration files.
const integration = process.env.HH_INTEGRATION === '1';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: integration
      ? ['__tests__/integration/**/*.test.ts']
      : ['**/__tests__/**/*.test.ts'],
    exclude: integration
      ? ['**/node_modules/**']
      : ['**/node_modules/**', '__tests__/integration/**'],
  },
});
