import { defineConfig, devices } from '@playwright/test';

const PORT = 1414;
const full = !!process.env.E2E_FULL;
const metrics = !!process.env.E2E_METRICS;

const browsers = [
  { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ...(full
    ? [
        // screenshots only on Chromium: baselines for every browser would bloat the repo
        { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testIgnore: /visual\.spec/ },
        // 1 retry: Linux WebKit's GStreamer audio sometimes misses seeks/duration on the stub mp3
        // (~1 in 30 player tests, also before the modernization); Safari itself uses AVFoundation
        {
          name: 'webkit',
          retries: 1,
          use: { ...devices['Desktop Safari'] },
          testIgnore: /visual\.spec/,
        },
      ]
    : []),
];

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{testFilePath}/{arg}{ext}',
  // pages are local + stubbed, a healthy test takes ~1s: fail fast instead of hanging
  timeout: 15_000,
  fullyParallel: true,
  workers: 4, // more workers (e.g. 20 on a 20-core machine) make tests time out
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list'], ['html', { outputFolder: './playwright-report', open: 'never' }]],
  expect: {
    timeout: 5_000,
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0 },
  },
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'ru-RU',
    timezoneId: 'UTC',
    trace: 'retain-on-failure',
    actionTimeout: 5_000,
    navigationTimeout: 10_000,
  },
  // metrics/ is a report, not a test: only runs via `npm run metrics`
  projects: metrics
    ? [
        {
          name: 'metrics',
          testDir: './metrics',
          timeout: 120_000,
          use: { ...devices['Desktop Chrome'] },
        },
      ]
    : browsers,
  webServer: {
    // production asset build (npm run build) must exist; e2e/run.sh does it
    command: `hugo server --config config.toml,e2e/hugo.toml --port ${PORT} --bind 0.0.0.0 --baseURL http://localhost:${PORT}/ --appendPort=false --disableLiveReload --renderToMemory --minify`,
    cwd: '..',
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
