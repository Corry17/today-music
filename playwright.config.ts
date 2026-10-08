import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 7000 },
  reporter: "list",
  use: {
    ...devices["iPhone 13"],
    defaultBrowserType: "chromium",
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    baseURL: "http://127.0.0.1:43123",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    reducedMotion: "reduce",
    timezoneId: "Asia/Shanghai",
  },
  webServer: {
    command: "npm run start -- --port 43123",
    url: "http://127.0.0.1:43123",
    reuseExistingServer: false,
    env: { QWEATHER_API_HOST: "", QWEATHER_API_KEY: "" },
    timeout: 30_000,
  },
});
