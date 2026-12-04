import { describe, expect, it } from "vitest";
import { app } from "../../src/server";

describe("GET /api/health", () => {
  it("returns a validated health response with security headers", async () => {
    const DB = { prepare: () => ({ first: async <T>() => ({ ok: 1 }) as T }) } as unknown as D1Database;
    const response = await app.request("/api/health", {}, { DB } as unknown as Env);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { status: "ok" } });
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
  });

  it("returns unavailable when D1 cannot be reached", async () => {
    const DB = { prepare: () => ({ first: async () => { throw new Error("D1 unavailable"); } }) } as unknown as D1Database;
    const response = await app.request("/api/health", {}, { DB } as unknown as Env);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: { code: "server_error" } });
  });
});
