import { defineConfig, devices } from '@playwright/test';

/**
 * Browser smoke tests against the production build (npm run test:e2e).
 * The game is driven through the window.__shikaku hook at the end of src/main.ts.
 */
const PORT = 4173;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    trace: 'off',
    ...devices['Desktop Chrome'],
    viewport: { width: 1000, height: 760 },
  },
  projects: [{ name: 'chromium' }],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
