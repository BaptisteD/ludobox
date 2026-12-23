import { defineConfig, devices } from '@playwright/test';

/**
 * E2E config. Spins up the Vite dev server and drives it as a mobile viewport
 * (the product is mobile-first, 390px baseline). Targeted smoke + flows.
 *
 * `PORT=5175 npx playwright test` runs against another port, so a second
 * checkout (a worktree) can test while a dev server already holds 5173 —
 * otherwise `reuseExistingServer` would silently drive that other checkout.
 */
const port = Number(process.env.PORT ?? 5173);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'] },
    },
  ],
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
