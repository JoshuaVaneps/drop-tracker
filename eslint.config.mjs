import js from '@eslint/js'
import next from '@next/eslint-plugin-next'
import a11y from 'eslint-plugin-jsx-a11y-x'
import hooks from 'eslint-plugin-react-hooks'
import { defineConfig, globalIgnores } from 'eslint/config'
import ts from 'typescript-eslint'

export default defineConfig(
  globalIgnores([
    '**/dist/',
    '**/.next/',
    '**/next-env.d.ts',
    'test-results/',
    'playwright-report/',
    'private/',
    'packages/db/src/generated/',
    '.claude/',
  ]),
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [ts.configs.strictTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    // Tests are left out of the builds, so they are typed by their own project.
    files: [
      '*.config.ts',
      'tests/**/*.ts',
      'apps/{api,worker}/**/*.test.ts',
      'packages/**/*.test.ts',
      'packages/db/prisma.config.ts',
      'packages/db/scripts/*.ts',
    ],
    languageOptions: { parserOptions: { projectService: false, project: 'tsconfig.tools.json' } },
  },
  {
    files: ['**/*.tsx'],
    plugins: { 'jsx-a11y-x': a11y, 'react-hooks': hooks },
    rules: { ...a11y.configs.recommended.rules, ...hooks.configs.recommended.rules },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    plugins: { '@next/next': next },
    rules: { ...next.configs.recommended.rules, ...next.configs['core-web-vitals'].rules },
    settings: { next: { rootDir: 'apps/web' } },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        URL: 'readonly',
        AbortSignal: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
      },
    },
  },
)
