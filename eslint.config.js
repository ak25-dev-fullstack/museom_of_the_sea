import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/coverage/**', '**/node_modules/**', '_template-backup/**'] },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  // Server: Node.js
  {
    files: ['server/**/*.ts'],
    languageOptions: { globals: globals.node },
  },

  // Claude Code hook scripts: plain Node.js
  {
    files: ['.claude/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },

  // The conversation engine must stay pure (see CLAUDE.md): no Express, no I/O,
  // and no imports from the outer layers that wrap it.
  {
    files: ['server/src/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'express',
              message: 'The engine must not depend on Express. Keep HTTP code in routes/.',
            },
            ...['fs', 'node:fs', 'fs/promises', 'node:fs/promises', 'http', 'node:http'].map(
              (name) => ({
                name,
                message: 'The engine must stay pure (no I/O). Pass data in as arguments.',
              }),
            ),
          ],
          patterns: [
            {
              group: ['**/routes/**', '**/middleware/**', '**/services/**', '**/testing/**'],
              message: 'The engine must not import from the layers that call it.',
            },
          ],
        },
      ],
      // Same input, same output: wording comes from the seeded picker (engine/random.ts).
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use the seeded picker (engine/random.ts).',
        },
        { object: 'Date', property: 'now', message: 'The engine must not read the clock.' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date']",
          message: 'The engine must not read the clock.',
        },
      ],
    },
  },

  // The test harness (server/src/testing/) is for tests only: production code must not import it.
  {
    files: ['server/src/**/*.ts'],
    ignores: ['server/src/testing/**', 'server/src/engine/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/testing/**', '**/testing/*'],
              message: 'server/src/testing/ is for tests only. Production code must not import it.',
            },
          ],
        },
      ],
    },
  },

  // Client: browser + React
  {
    files: ['client/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },

  // Project-wide rules
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-console': ['warn', { allow: ['warn', 'error', 'info'] }],
    },
  },

  // Must be last: turns off rules that conflict with Prettier
  prettier,
);
