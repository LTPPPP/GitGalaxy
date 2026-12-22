import { defineConfig } from '@playwright/test'

// Without GITHUB_TOKEN the dev server serves the demo galaxy, so this needs no secrets.
export default defineConfig({
  testDir: 'e2e',
  testMatch: /.*\.e2e\.ts/, // not *.spec.ts / *.test.ts: Vitest would try to run those
  use: { baseURL: 'http://localhost:3948' },
  webServer: {
    command: 'pnpm --filter web dev --port 3948',
    url: 'http://localhost:3948/api/health',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
