import { defineConfig, devices } from '@playwright/test';

const BASE = process.env.BASE_PATH ?? '/sahra/';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:4173${BASE}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'iPhone SE (WebKit)', use: { ...devices['iPhone SE'] } },
    { name: 'iPhone 15 Pro Max (WebKit)', use: { ...devices['iPhone 15 Pro Max'] } },
  ],
  webServer: {
    // Tests run against the production build so the service worker is real.
    command: 'npm run preview',
    url: `http://localhost:4173${BASE}`,
    reuseExistingServer: !process.env.CI,
    env: { BASE_PATH: BASE },
  },
});
