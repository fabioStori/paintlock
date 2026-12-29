import { defineConfig, devices } from '@playwright/test';
// Runs in the installed Edge, so no browser download is needed for the usual pass.
// Safari's engine is a second project: `npx playwright test --project=safari` (after `npx playwright install webkit`).
// Every test runs unseen, a few at a time, spread across files. The frame-time tests compare a busy
// table with a blank page timed in the same browser, so they hold up under the same load.
const port = Number(process.env.PORT ?? 5199); // another checkout can test alongside on its own port
export default defineConfig({
  testDir: 'tests', testMatch: '*.e2e.ts', fullyParallel: true, workers: 4, timeout: 60000,
  // On GitHub a shared machine runs them: a test that fails on load alone gets two more tries.
  retries: process.env.CI ? 2 : 0,
  // TONGUE=pt plays the game in Portuguese: the sweep and the comfort walks run in both languages.
  // Every way to play starts open (v0.107), as for a player from before; the tests of what opens as you play clear it.
  use: { headless: true, baseURL: `http://localhost:${port}`, viewport: { width: 1280, height: 800 },
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${port}`, localStorage: [{ name: 'paintlock.opened', value: '"all"' }, { name: 'paintlock.campaign', value: '{}' }, { name: 'paintlock.presets', value: '[]' }, /* set up one before: a first campaign begins at once (v0.124) */ ...(process.env.TONGUE ? [{ name: 'paintlock.lang', value: process.env.TONGUE }] : [])] }] } },
  projects: [
    { name: 'edge', use: { channel: 'msedge' } },
    { name: 'safari', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: { command: `npx vite --port ${port} --strictPort`, url: `http://localhost:${port}`, reuseExistingServer: true },
});
