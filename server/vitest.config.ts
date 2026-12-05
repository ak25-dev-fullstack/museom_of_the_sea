import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Show console output from passing tests too, so the content checks' data report
    // ("[content check] …" in tests/content/contentChecks.test.ts) appears in every run and in CI.
    silent: false,
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/index.ts'],
    },
  },
});
