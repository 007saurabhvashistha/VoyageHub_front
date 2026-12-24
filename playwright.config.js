import { defineConfig, devices } from '@playwright/test';

// Ports differ from the normal dev ports (5180 / 4000) so an e2e run can sit next to a dev session.
const apiPort = process.env.E2E_API_PORT ?? '4100';
const webPort = process.env.E2E_WEB_PORT ?? '5190';
const baseURL = `http://localhost:${webPort}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Fresh embedded database, migrations, demo accounts, then the API. See e2e/support/start-backend.mjs.
      command: 'node e2e/support/start-backend.mjs',
      url: `http://localhost:${apiPort}/v1/health/ready`,
      env: { E2E_API_PORT: apiPort, E2E_WEB_PORT: webPort },
      reuseExistingServer: false,
      timeout: 240_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: 'npx vite --port ' + webPort + ' --strictPort',
      url: baseURL,
      env: { VITE_API_PROXY_TARGET: `http://localhost:${apiPort}`, VITE_DEV_PORT: webPort },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
