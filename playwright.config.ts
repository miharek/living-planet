import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  reporter: 'list',
  use: {
    // The offline test turns the service worker on for itself.
    serviceWorkers: 'block',
    baseURL: 'http://localhost:4173',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        // Headless Chrome needs software WebGL when no GPU is present (CI).
        launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
      },
    },
    // Safari's engine, for the smoke test only: screenshots are taken once, in Chrome.
    { name: 'webkit', use: { browserName: 'webkit' }, testMatch: /(smoke|walk)\.spec\.ts/ },
    { name: 'firefox', use: { browserName: 'firefox' }, testMatch: /(smoke|walk)\.spec\.ts/ },
  ],
  webServer: {
    // The test build, with the ?hour= and ?still switches the deployed game does not have.
    command: 'VITE_TEST_HOOKS=1 npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
});
