import { defineConfig } from '@playwright/test';

const baseURL = process.env['DASHBOARD_E2E_URL'] || 'http://127.0.0.1:4212';

export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env['CI'],
  use: { baseURL, trace: 'retain-on-failure', channel: process.env['PLAYWRIGHT_CHANNEL'] },
  webServer: process.env['DASHBOARD_E2E_URL'] ? undefined : {
    command: 'bun run start --host 127.0.0.1 --port 4212',
    url: baseURL,
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
