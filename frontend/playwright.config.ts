import { defineConfig, devices } from "@playwright/test";

/**
 * Runs against a manually-started, isolated stack (see e2e/README.md):
 * backend on 8010 against the disposable `businessos_e2e` database, frontend
 * dev server on 5174. Playwright does not start these itself so the same
 * disposable database can be inspected/reused between local runs.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:5174",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
});
