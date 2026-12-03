// Playwright settings for the browser tests (ui.spec.ts). Run from the
// repository root after `npm run build`:
//   npx playwright test -c docs/test-scripts/playwright.config.ts
//
// It starts the real server on port 3902 with a new, temporary SQLite database
// filled with the sample data, so your own database is never touched.

import { defineConfig } from '@playwright/test';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const port = 3902;

export default defineConfig({
  testDir: '.',
  testMatch: 'ui.spec.ts',
  // The tests run one after another, in file order, like one long session:
  // later tests use bookings that earlier tests made.
  workers: 1,
  fullyParallel: false,
  timeout: 30_000,
  reporter: [['list']],
  outputDir: path.join(os.tmpdir(), 'lab-booking-ui-results'),
  use: {
    baseURL: `http://localhost:${port}`,
    channel: 'chrome', // the Google Chrome already installed on the computer
    viewport: { width: 1280, height: 800 },
    // Browser and server both use the computer's own time zone, so "today"
    // is the same day for both.
    locale: 'en-US',
  },
  webServer: {
    command: 'node --import tsx server/index.ts',
    cwd: repoRoot,
    port,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      NODE_ENV: 'test',
      PORT: String(port),
      DATABASE_FILE: path.join(os.tmpdir(), `lab-booking-ui-${Date.now()}.db`),
      DEMO_MODE: 'true',
      SEED_PASSWORD: 'Password123',
      SMTP_HOST: '',
      ANTHROPIC_API_KEY: '',
      ANTHROPIC_AUTH_TOKEN: '',
    },
  },
});
