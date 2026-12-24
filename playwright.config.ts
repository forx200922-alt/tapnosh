import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  // Browser tests share the local D1 fixtures and mutate restaurant settings.
  workers: 1,
  use: { baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:8787" },
  webServer: process.env.PLAYWRIGHT_BASE_URL ? [] : {
    command: "pnpm dev --ip 127.0.0.1 --var BASE_URL:http://localhost:8787",
    url: "http://127.0.0.1:8787/api/health",
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
  },
});
