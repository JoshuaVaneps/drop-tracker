import { defineConfig } from 'vitest/config'

// Workspace packages are tested from source, so no build is needed first.
const conditions = ['@drop-tracker/source', 'module', 'node', 'development|production']
const shared = { resolve: { conditions }, ssr: { resolve: { conditions } } }

export default defineConfig({
  test: {
    projects: [
      {
        ...shared,
        test: {
          name: 'node',
          include: ['packages/**/*.test.ts', 'apps/{api,worker,web}/**/*.test.ts'],
          exclude: ['**/*.int.test.ts', '**/node_modules/**', '**/dist/**'],
        },
      },
      {
        ...shared,
        test: {
          name: 'browser',
          environment: 'jsdom',
          include: ['apps/spa/**/*.test.tsx', 'packages/ui/**/*.test.tsx'],
        },
      },
      {
        ...shared,
        test: {
          name: 'integration',
          include: ['{apps,packages}/**/*.int.test.ts'],
          exclude: ['**/node_modules/**', '**/dist/**'],
        },
      },
    ],
  },
})
