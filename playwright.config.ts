import { defineConfig, devices } from "@playwright/test";

import { API_ORIGIN, NEXT_PORT, WEB_ORIGIN } from "./tests/e2e/ports";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/fake-server.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: "list",
  use: {
    baseURL: WEB_ORIGIN,
    ignoreHTTPSErrors: true,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: `pnpm build && pnpm exec next start --hostname 127.0.0.1 --port ${NEXT_PORT}`,
    url: `http://127.0.0.1:${NEXT_PORT}/login`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      MYJCARD_API_INTERNAL_URL: API_ORIGIN,
      MYJCARD_ENV: "ci",
      LOG_LEVEL: "warn",
      OTEL_SDK_DISABLED: "true",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
