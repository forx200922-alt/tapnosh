import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { AdminActor } from "../../src/server/admin/authentication";
import { accountRoutes } from "../../src/server/admin/accounts/routes";
import { createD1Harness } from "../helpers/d1";

describe("admin account options", () => {
  it("returns restaurant-create choices without billing fields", async () => {
    const { sql, database } = createD1Harness();
    try {
      sql.prepare(`INSERT INTO accounts (id, business_name, owner_name, owner_phone, plan, status, trial_ends_at, started_at, created_at)
        VALUES ('account-1', 'Cafe One', 'Owner', '03001234567', 'monthly', 'trial', '2099-01-01', 1, 1)`).run();
      const app = new Hono<{ Bindings: Env; Variables: { actor: AdminActor } }>();
      app.route("/accounts", accountRoutes);
      const response = await app.request("/accounts/options", {}, { DB: database } as Env);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ data: { items: [{ id: "account-1", businessName: "Cafe One" }] } });
    } finally { sql.close(); }
  });
});
