import { defineConfig, devices } from '@playwright/test'

/**
 * Playwright E2E config for the Los Huapes public site.
 *
 * Run:  npm run test:e2e
 * UI:   npm run test:e2e -- --ui
 *
 * The webServer builds and starts the Next.js app before running tests.
 * reuseExistingServer=true lets you keep `npm run dev` running during
 * local development without a full rebuild on each test run.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],

  use: {
    baseURL: 'http://localhost:3000',
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
    // Silence external fetch errors (AppSync, Resend) during tests
    extraHTTPHeaders: { 'x-e2e': '1' },
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: {
    // Build first (catches type errors), then start the production server.
    // In local dev with reuseExistingServer=true you can skip the build by
    // running `npm run dev` separately before `npm run test:e2e`.
    command: 'npm run build && npm run start',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
})
