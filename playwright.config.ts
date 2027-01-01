import { defineConfig, devices } from '@playwright/test'

// scripts/with-ports.mjs sets these from the folder, so parallel worktrees never share a server.
const port = (name: string): string => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set. Run pnpm test:e2e, not playwright directly.`)
  return value
}
const web = `http://127.0.0.1:${port('WEB_PORT')}`

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: Boolean(process.env.CI),
  retries: 0, // A flaky test is fixed, not retried until green.
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: web, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node apps/api/dist/main.js',
      url: `http://127.0.0.1:${port('API_PORT')}/readyz`,
      reuseExistingServer: false,
    },
    {
      command: 'pnpm --filter @drop-tracker/web start',
      url: `${web}/healthz`,
      reuseExistingServer: false,
    },
  ],
})
