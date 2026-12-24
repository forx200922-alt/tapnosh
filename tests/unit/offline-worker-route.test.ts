import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("offline service worker route", () => {
  it("sends the root diner service worker route to the Worker before static assets", () => {
    const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8")) as {
      assets?: { run_worker_first?: string[] };
    };
    expect(config.assets?.run_worker_first).toContain("/diner-sw.js");
  });
});
