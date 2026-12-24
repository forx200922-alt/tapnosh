import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { accountRoutes } from "../../src/server/admin/accounts/routes";
import type { AdminActor } from "../../src/server/admin/authentication";
import { createD1Harness } from "../helpers/d1";

describe("Mark as Paid route", () => {
  it("records one row per month and returns a conflict for an overlapping month", async () => {
    const { sql, database } = createD1Harness();
    let batchError = "";
    const originalBatch = database.batch.bind(database);
    database.batch = async (statements) => { try { return await originalBatch(statements); } catch (error) { batchError = error instanceof Error ? error.message : String(error); throw error; } };
    try {
      sql.prepare("INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt,role) VALUES ('admin-1','Admin','admin@example.test',1,1798761600000,1798761600000,'admin')").run();
      sql.prepare("INSERT INTO accounts(id,business_name,owner_name,owner_phone,plan,status,trial_ends_at,started_at,grace_days,created_at,handover_on,trial_enabled,price_per_card_snapshot) VALUES ('a','Cafe','Owner','0300','monthly','paused','2026-12-31',1798761600000,7,1798761600000,'2027-01-01',0,600)").run();
      const app = new Hono<{ Bindings: Env; Variables: { actor: AdminActor } }>();
      app.use("*", async (context, next) => { context.set("actor", { id: "admin-1", role: "admin", accountId: null, mustChangePassword: false }); await next(); });
      app.route("/accounts", accountRoutes);
      const body = { from_month: "2027-01", months: 2, amount_rs: 1200, method: "cash", paid_on: "2027-01-01" };
      const first = await app.request("http://localhost/accounts/a/payments", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }, { DB: database } as Env);
      expect(first.status, batchError).toBe(201);
      expect(sql.prepare("SELECT period_start,period_end,amount_rs FROM payments WHERE account_id='a' ORDER BY period_start").all()).toEqual([
        { period_start: "2027-01-01", period_end: "2027-01-31", amount_rs: 600 },
        { period_start: "2027-02-01", period_end: "2027-02-28", amount_rs: 600 },
      ]);
      const duplicate = await app.request("http://localhost/accounts/a/payments", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, months: 1 }) }, { DB: database } as Env);
      expect(duplicate.status).toBe(409);
      expect(sql.prepare("SELECT COUNT(*) AS count FROM payments WHERE account_id='a'").get()).toEqual({ count: 2 });
      const latest = sql.prepare("SELECT id FROM payments WHERE account_id='a' ORDER BY period_end DESC LIMIT 1").get() as { id: string };
      const voided = await app.request(`http://localhost/accounts/a/payments/${latest.id}/void`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ void_reason: "Entered by mistake" }) }, { DB: database } as Env);
      expect(voided.status).toBe(200);
      expect(sql.prepare("SELECT paid_until FROM accounts WHERE id='a'").get()).toEqual({ paid_until: "2027-01-31" });
      const detail = await app.request("http://localhost/accounts/a", {}, { DB: database } as Env);
      expect((await detail.json() as { data: { account: { paidUntil: string } } }).data.account.paidUntil).toBe("2027-01-31");
    } finally { sql.close(); }
  });
});
