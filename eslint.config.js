import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['dist', 'screenshots', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['public/sw.js'],
    languageOptions: {
      globals: {
        self: 'readonly',
        caches: 'readonly',
        fetch: 'readonly',
        location: 'readonly',
        URL: 'readonly',
      },
    },
  },
  {
    // CLAUDE.md rules 4 and 5: the simulation is pure and deterministic.
    files: ['src/sim/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'three',
                'three/*',
                'preact',
                'preact/*',
                '@preact/*',
                '**/render/**',
                '**/ui/**',
                '**/save/**',
              ],
              message: 'src/sim imports nothing from render, ui, save, Preact or Three.js.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        ...['window', 'document', 'navigator', 'localStorage', 'indexedDB', 'performance'],
        ...['setTimeout', 'setInterval', 'requestAnimationFrame', 'queueMicrotask'],
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Randomness comes from the seed.' },
        { object: 'Date', property: 'now', message: 'Time comes in as an argument.' },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: 'ClassDeclaration', message: 'No classes in src/sim.' },
        { selector: "NewExpression[callee.name='Date']", message: 'Time comes in as an argument.' },
      ],
    },
  },
);
