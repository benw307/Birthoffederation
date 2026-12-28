// Browser checks. They run against the built game: `npm run build` first.
// CHROMIUM=/path/to/chrome uses a browser already on the machine instead of Playwright's own download.
import { defineConfig } from '@playwright/test';

const chromium = process.env.CHROMIUM ? { launchOptions: { executablePath: process.env.CHROMIUM } } : {};

export default defineConfig({
  testDir: './e2e',
  timeout: 240_000,
  // the speed checks need the machine to themselves
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173/' },
  webServer: { command: 'npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173/', reuseExistingServer: true },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', ...chromium } },
    { name: 'webkit', testMatch: /same-seed|shell/, use: { browserName: 'webkit' } }
  ]
});
