import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/**', 'reportes/**', 'evidencias/**'] },
  {
    files: ['codigo/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      ...js.configs.recommended.rules,
      'no-unused-vars': ['warn', { args: 'after-used', argsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
      'complexity': ['warn', { max: 12 }],
      'max-depth': ['warn', 4],
      'eqeqeq': ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'warn'
    }
  },
  { files: ['codigo/*/src/**/*.js'], languageOptions: { globals: globals.node } },
  { files: ['codigo/*/public/**/*.js'], languageOptions: { globals: globals.browser } }
];
