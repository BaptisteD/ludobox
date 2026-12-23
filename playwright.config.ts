import { defineConfig, devices } from '@playwright/test';

/**
 * E2E config. Spins up the Vite dev server and drives it as a mobile viewport
 * (the product is mobile-first, 390px baseline). Targeted smoke + flows.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'] },
    },
    // Safari's engine, for what Chromium cannot see: the two size scrollable
    // overflow differently. Scoped to the layout guard to keep the run short.
    {
      name: 'mobile-webkit',
      testMatch: /layout\.spec\.ts/,
      use: { ...devices['iPhone 15'] },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
