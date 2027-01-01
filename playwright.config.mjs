// Drives the built website on a desktop and on a phone: npm run build, then
// npm run e2e. What each old function became and which test covers it is in
// e2e/FUNCTIONS.md.
import {defineConfig, devices} from '@playwright/test'

const port = Number(process.env.E2E_PORT ?? 5300)
export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.spec.mjs',
  // The tests of one file share a page, because opening LocLab takes longer
  // than most of the tests. A test that fails gets a new one.
  workers: process.env.CI ? 1 : 2,
  timeout: 90_000,
  expect: {timeout: 20_000},
  forbidOnly: true,
  reporter: [['list']],
  // Node reads the files of the simulator as they are.
  build: {external: ['**/lab/**']},
  outputDir: 'test-results',
  // A control that can't be reached shows after half a minute, not at the end of the test.
  use: {baseURL: `http://localhost:${port}`, trace: 'off', acceptDownloads: true, actionTimeout: 30_000},
  webServer: {command: `node e2e/serve.mjs ${port}`, port, reuseExistingServer: true},
  projects: [
    {name: 'desktop', use: {viewport: {width: 1440, height: 900}}},
    {name: 'phone', use: {...devices['Pixel 7'], viewport: {width: 390, height: 844}, deviceScaleFactor: 1}},
  ],
})
