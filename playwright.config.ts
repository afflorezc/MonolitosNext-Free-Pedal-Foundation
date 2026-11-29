import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";
const disabledBaseURL = "http://127.0.0.1:3101";
const previewSecret = process.env.E2E_PREVIEW_SECRET ?? "free-pedal-local-e2e";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    extraHTTPHeaders: { "x-e2e-preview-secret": previewSecret },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "mobile", use: { ...devices["iPhone 13"], browserName: "chromium", viewport: { width: 375, height: 812 } } },
    { name: "tablet", use: { ...devices["iPad (gen 7)"], browserName: "chromium", viewport: { width: 768, height: 1024 } } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], browserName: "chromium", viewport: { width: 1440, height: 900 } } },
  ],
  webServer: [
    {
      command: "npm run start -- --hostname 127.0.0.1 --port 3100",
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { E2E_PREVIEW: "true", E2E_PREVIEW_SECRET: previewSecret },
    },
    {
      command: "E2E_PREVIEW=false E2E_PREVIEW_SECRET='' npm run start -- --hostname 127.0.0.1 --port 3101",
      url: disabledBaseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { E2E_PREVIEW: "false", E2E_PREVIEW_SECRET: "" },
    },
  ],
});
