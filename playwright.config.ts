import { defineConfig } from '@playwright/test'

// Without GITHUB_TOKEN the dev server serves the demo galaxy, so this needs no secrets.
// Next allows one dev server per app: set E2E_PORT to test against one that is already running.
const port = process.env.E2E_PORT ?? '3948'

export default defineConfig({
  testDir: 'e2e',
  testMatch: /.*\.e2e\.ts/, // not *.spec.ts / *.test.ts: Vitest would try to run those
  use: { baseURL: `http://localhost:${port}` },
  webServer: {
    command: `pnpm --filter web dev --port ${port}`,
    url: `http://localhost:${port}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
