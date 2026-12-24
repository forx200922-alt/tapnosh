import { afterEach, describe, expect, it } from "vitest";
import { app } from "../../src/server";
import { createD1Harness } from "../helpers/d1";

const BASE_URL = "https://tapnosh.example";
const AUTHORIZED_API_PREFIXES = ["/api/admin/", "/api/panel/"] as const;
const HTTP_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

describe("protected API route authorization", () => {
  let closeDatabase: (() => void) | undefined;
  afterEach(() => { closeDatabase?.(); closeDatabase = undefined; });

  it("rejects unauthenticated requests on every registered admin and owner route", async () => {
    const harness = createD1Harness();
    closeDatabase = () => harness.sql.close();
    const env = {
      DB: harness.database,
      BASE_URL,
      BETTER_AUTH_SECRET: "test-auth-secret-with-at-least-32-characters",
    } as unknown as Env;
    const protectedRoutes = app.routes.filter(({ path, method }) =>
      AUTHORIZED_API_PREFIXES.some((prefix) => path.startsWith(prefix)) && HTTP_METHODS.has(method),
    );

    expect(protectedRoutes.length).toBeGreaterThan(0);
    for (const route of protectedRoutes) {
      const path = route.path.replace(/:([^/]+)/gu, "route-test-id").replace(/\*/gu, "route-test");
      const response = await app.request(new URL(path, BASE_URL).toString(), {
        method: route.method,
        headers: { Origin: BASE_URL },
      }, env);
      expect(response.status, `${route.method} ${path}`).toBe(401);
    }
  });
});
