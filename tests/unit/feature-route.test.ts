import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { accountRoutes } from "../../src/server/admin/accounts/routes";
import { publicPremiumRoutes } from "../../src/server/public/premium";
import { publicRoutes } from "../../src/server/public/routes";
import type { AdminActor } from "../../src/server/admin/authentication";
import { createD1Harness } from "../helpers/d1";

describe("admin feature switches", () => {
  it("hides an entitled feature without deleting account content and audits the change", async () => {
    const { sql, database } = createD1Harness();
    try {
      sql.prepare("INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt,role) VALUES ('admin-1','Admin','admin@example.test',1,1798761600000,1798761600000,'admin')").run();
      sql.prepare("INSERT INTO accounts(id,business_name,owner_name,owner_phone,plan,status,trial_ends_at,started_at,grace_days,created_at,handover_on,trial_enabled,pack_premium) VALUES ('a','Cafe','Owner','0300','monthly','active','2027-01-01',1798761600000,7,1798761600000,'2027-01-01',0,1)").run();
      const app = new Hono<{ Bindings: Env; Variables: { actor: AdminActor } }>();
      app.use("*", async (context, next) => { context.set("actor", { id: "admin-1", role: "admin", accountId: null, mustChangePassword: false }); await next(); });
      app.route("/accounts", accountRoutes);
      const patch = await app.request("http://localhost/accounts/a/features/menu", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled: false }) }, { DB: database } as Env);
      expect(patch.status).toBe(200);
      const response = await app.request("http://localhost/accounts/a/features", {}, { DB: database } as Env);
      const body = await response.json() as { data: { enabled: string[]; disabled: string[] } };
      expect(body.data.enabled).not.toContain("menu");
      expect(body.data.enabled).toContain("deals");
      expect(body.data.disabled).toContain("menu");
      expect(sql.prepare("SELECT action FROM audit_log WHERE entity='a'").get()).toEqual({ action: "account.feature.update" });
      expect(sql.prepare("SELECT pack_premium FROM accounts WHERE id='a'").get()).toEqual({ pack_premium: 1 });
    } finally { sql.close(); }
  });

  it("activates a priced add-on and keeps its purchase when hidden", async () => {
    const { sql, database } = createD1Harness();
    try {
      sql.prepare("INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt,role) VALUES ('admin-1','Admin','admin@example.test',1,1798761600000,1798761600000,'admin')").run();
      sql.prepare("INSERT INTO accounts(id,business_name,owner_name,owner_phone,plan,status,trial_ends_at,started_at,grace_days,created_at,handover_on,trial_enabled) VALUES ('a','Cafe','Owner','0300','monthly','active','2027-01-01',1798761600000,7,1798761600000,'2027-01-01',0)").run();
      const app = new Hono<{ Bindings: Env; Variables: { actor: AdminActor } }>();
      app.use("*", async (context, next) => { context.set("actor", { id: "admin-1", role: "admin", accountId: null, mustChangePassword: false }); await next(); });
      app.route("/accounts", accountRoutes);
      const enable = await app.request("http://localhost/accounts/a/addons/pic_menu", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled: true }) }, { DB: database } as Env);
      expect(enable.status).toBe(200);
      expect(sql.prepare("SELECT price_paid,active FROM account_addons WHERE account_id='a' AND feature_key='pic_menu'").get()).toEqual({ price_paid: 50, active: 1 });
      const disable = await app.request("http://localhost/accounts/a/addons/pic_menu", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled: false }) }, { DB: database } as Env);
      expect(disable.status).toBe(200);
      expect(sql.prepare("SELECT price_paid,active FROM account_addons WHERE account_id='a' AND feature_key='pic_menu'").get()).toEqual({ price_paid: 50, active: 0 });
    } finally { sql.close(); }
  });

  it("charges for a new pack once and preserves its purchase when toggled", async () => {
    const { sql, database } = createD1Harness();
    try {
      sql.prepare("INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt,role) VALUES ('admin-1','Admin','admin@example.test',1,1798761600000,1798761600000,'admin')").run();
      sql.prepare("INSERT INTO accounts(id,business_name,owner_name,owner_phone,plan,status,trial_ends_at,started_at,grace_days,created_at,handover_on,trial_enabled) VALUES ('a','Cafe','Owner','0300','monthly','active','2027-01-01',1798761600000,7,1798761600000,'2027-01-01',0)").run();
      const app = new Hono<{ Bindings: Env; Variables: { actor: AdminActor } }>();
      app.use("*", async (context, next) => { context.set("actor", { id: "admin-1", role: "admin", accountId: null, mustChangePassword: false }); await next(); });
      app.route("/accounts", accountRoutes);
      const request = (enabled: boolean, confirmedPriceRs?: number) => app.request("http://localhost/accounts/a/packs/premium", {
        method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled, ...(confirmedPriceRs === undefined ? {} : { confirmed_price_rs: confirmedPriceRs }) }),
      }, { DB: database } as Env);
      expect((await request(true)).status).toBe(409);
      expect((await request(true, 800)).status).toBe(200);
      expect(sql.prepare("SELECT pack_premium FROM accounts WHERE id='a'").get()).toEqual({ pack_premium: 1 });
      expect((await request(false)).status).toBe(200);
      expect(sql.prepare("SELECT pack_premium FROM accounts WHERE id='a'").get()).toEqual({ pack_premium: 0 });
      expect((await request(true)).status).toBe(200);
      expect(sql.prepare("SELECT COUNT(*) AS count FROM payments WHERE account_id='a' AND kind='pack' AND pack_key='premium' AND voided_at IS NULL").get()).toEqual({ count: 1 });
      expect(sql.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE entity='a' AND action='account.pack.update'").get()).toEqual({ count: 3 });
    } finally { sql.close(); }
  });

  it("blocks direct menu access when the menu feature is switched off", async () => {
    const { sql, database } = createD1Harness();
    try {
      sql.prepare("INSERT INTO accounts(id,business_name,owner_name,owner_phone,plan,status,trial_ends_at,started_at,grace_days,created_at,handover_on,trial_enabled,pack_premium) VALUES ('a','Cafe','Owner','0300','monthly','trial','2099-01-01',1798761600000,7,1798761600000,'2099-01-02',1,1)").run();
      sql.prepare("INSERT INTO restaurants(id,account_id,name,slug,created_at) VALUES ('r','a','Cafe','cafe',1798761600000)").run();
      sql.prepare("INSERT INTO account_feature_overrides(account_id,feature_key,enabled,updated_at) VALUES ('a','menu',0,1798761600000)").run();
      const app = new Hono<{ Bindings: Env }>();
      app.route("/", publicPremiumRoutes);
      const response = await app.request("http://localhost/restaurants/cafe/menu", {}, { DB: database } as Env);
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ error: { code: "pack_required" } });
    } finally { sql.close(); }
  });

  it("uses the price currently saved in settings for a new pack", async () => {
    const { sql, database } = createD1Harness();
    try {
      sql.prepare("INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt,role) VALUES ('admin-1','Admin','admin@example.test',1,1798761600000,1798761600000,'admin')").run();
      sql.prepare("INSERT INTO accounts(id,business_name,owner_name,owner_phone,plan,status,trial_ends_at,started_at,grace_days,created_at,handover_on,trial_enabled) VALUES ('a','Cafe','Owner','0300','monthly','active','2027-01-01',1798761600000,7,1798761600000,'2027-01-01',0)").run();
      const oldValue = sql.prepare("SELECT value FROM settings WHERE key='prices'").get() as { value: string };
      const prices = JSON.parse(oldValue.value) as Record<string, number>;
      prices.premium_pack_rs = 900;
      sql.prepare("UPDATE settings SET value=? WHERE key='prices'").run(JSON.stringify(prices));
      const app = new Hono<{ Bindings: Env; Variables: { actor: AdminActor } }>();
      app.use("*", async (context, next) => { context.set("actor", { id: "admin-1", role: "admin", accountId: null, mustChangePassword: false }); await next(); });
      app.route("/accounts", accountRoutes);
      const choose = (price: number) => app.request("http://localhost/accounts/a/packs/premium", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled: true, confirmed_price_rs: price }) }, { DB: database } as Env);
      expect((await choose(800)).status).toBe(409);
      expect((await choose(900)).status).toBe(200);
      expect(sql.prepare("SELECT amount_rs FROM payments WHERE account_id='a' AND kind='pack'").get()).toEqual({ amount_rs: 900 });
    } finally { sql.close(); }
  });

  it("shows the settings WhatsApp number on a blocked restaurant page", async () => {
    const { sql, database } = createD1Harness();
    try {
      sql.prepare("INSERT INTO accounts(id,business_name,owner_name,owner_phone,plan,status,trial_ends_at,started_at,grace_days,created_at,handover_on,trial_enabled) VALUES ('a','Cafe','Owner','0300','monthly','paused','2026-01-01',1767225600000,7,1767225600000,'2026-01-01',0)").run();
      sql.prepare("INSERT INTO restaurants(id,account_id,name,slug,created_at) VALUES ('r','a','Cafe','cafe',1767225600000)").run();
      sql.prepare("UPDATE settings SET value='\"923001112233\"' WHERE key='support_whatsapp'").run();
      const app = new Hono<{ Bindings: Env }>();
      app.route("/", publicRoutes);
      const response = await app.request("http://localhost/restaurants/cafe", {}, { DB: database } as Env);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ data: { status: "paused", reason: "blocked", whatsappUrl: "https://wa.me/923001112233" } });
    } finally { sql.close(); }
  });
});
