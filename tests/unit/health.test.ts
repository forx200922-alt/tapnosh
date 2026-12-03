import { describe, expect, it } from "vitest";
import { app } from "../../src/server";

describe("GET /api/health", () => {
  it("returns a validated health response with security headers", async () => {
    const response = await app.request("/api/health");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { status: "ok" } });
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
  });
});
