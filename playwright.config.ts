import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL: "http://127.0.0.1:8787" },
  webServer: {
    command: "pnpm build && pnpm dev --ip 127.0.0.1",
    url: "http://127.0.0.1:8787/api/health",
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
  },
});
