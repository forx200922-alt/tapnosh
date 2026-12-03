import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/server/lib/schema.ts",
  out: "./migrations",
  dialect: "sqlite",
  dbCredentials: { url: "./local.db" },
});
