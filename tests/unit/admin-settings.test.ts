import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { adminSettingsRoutes } from "../../src/server/admin/settings";
import { loadPricingSettings } from "../../src/server/admin/accounts/pricing-repository";
import type { AdminActor } from "../../src/server/admin/authentication";
import { createD1Harness } from "../helpers/d1";

describe("admin settings", () => {
  it("saves validated prices, applies them immediately, and resets the section", async () => {
    const { sql, database } = createD1Harness();
    try {
      sql.prepare("INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt,role) VALUES ('admin-1','Admin','admin@example.test',1,1798761600000,1798761600000,'admin')").run();
      const app = new Hono<{ Bindings: Env; Variables: { actor: AdminActor } }>();
      app.use("*", async (context, next) => { context.set("actor", { id: "admin-1", role: "admin", accountId: null, mustChangePassword: false }); await next(); });
      app.route("/settings", adminSettingsRoutes);
      const get = () => app.request("http://localhost/settings", {}, { DB: database } as Env);
      const initial = await (await get()).json() as { data: { pricing: Record<string, unknown> } };
      const changed = { ...initial.data.pricing, premium_pack_rs: 925 };
      const saved = await app.request("http://localhost/settings/pricing", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(changed) }, { DB: database } as Env);
      expect(saved.status).toBe(200);
      expect((await loadPricingSettings(database)).packs.premium).toBe(925);
      const invalid = await app.request("http://localhost/settings/pricing", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...changed, premium_pack_rs: -1 }) }, { DB: database } as Env);
      expect(invalid.status).toBe(400);
      expect((await loadPricingSettings(database)).packs.premium).toBe(925);
      const reset = await app.request("http://localhost/settings/pricing/reset", { method: "POST" }, { DB: database } as Env);
      expect(reset.status).toBe(200);
      expect((await loadPricingSettings(database)).packs.premium).toBe(800);
      expect(sql.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='settings.update' AND entity='pricing'").get()).toEqual({ count: 2 });
    } finally { sql.close(); }
  });
});
