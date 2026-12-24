import { Hono } from "hono";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { AdminActor } from "../../src/server/admin/authentication";
import { accountRoutes } from "../../src/server/admin/accounts/routes";
import { createD1Storage } from "../../src/server/lib/storage";
import { createD1Harness } from "../helpers/d1";

function createAdminApp() {
  const app = new Hono<{ Bindings: Env; Variables: { actor: AdminActor } }>();
  app.use("*", async (context, next) => {
    context.set("actor", { id: "admin-1", role: "admin", accountId: null, mustChangePassword: false });
    await next();
  });
  app.route("/accounts", accountRoutes);
  return app;
}

describe("account deletion", () => {
  it("keeps existing event-to-card links intact while applying the nullable card and payment references", () => {
    const { sql } = createD1Harness({ beforeMigration: "0029-account-delete.sql" });
    try {
      const now = Date.now();
      sql.prepare(`INSERT INTO accounts (id, business_name, owner_name, owner_phone, plan, status, trial_ends_at, started_at, grace_days, created_at)
        VALUES ('account-1', 'Test Cafe', 'Amina', '03001234567', 'monthly', 'active', '2027-01-01', ?, 7, ?)`).run(now, now);
      sql.prepare(`INSERT INTO restaurants (id, account_id, name, slug, theme, default_language, created_at)
        VALUES ('restaurant-1', 'account-1', 'Test Cafe', 'test-cafe', '{}', 'en', ?)`).run(now);
      sql.prepare(`INSERT INTO cards (id, code, restaurant_id, table_number, status, created_at)
        VALUES ('card-1', 'ABCD2345', 'restaurant-1', 1, 'active', ?)`).run(now);
      sql.prepare(`INSERT INTO events (id, restaurant_id, card_id, type, created_at)
        VALUES ('event-1', 'restaurant-1', 'card-1', 'tap', ?)`).run(now);
      const migration = readFileSync(resolve(process.cwd(), "migrations", "0029-account-delete.sql"), "utf8");
      for (const statement of migration.split("--> statement-breakpoint")) if (statement.trim()) sql.exec(statement.trim());
      expect(sql.prepare("SELECT card_id FROM events WHERE id='event-1'").get()).toEqual({ card_id: "card-1" });
      expect(sql.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
      expect(sql.prepare("PRAGMA foreign_key_list(cards)").all()).toContainEqual(expect.objectContaining({ table: "restaurants", on_delete: "SET NULL" }));
      expect(sql.prepare("PRAGMA foreign_key_list(payments)").all()).toContainEqual(expect.objectContaining({ table: "accounts", on_delete: "SET NULL" }));
    } finally { sql.close(); }
  });

  it("requires the exact business name and preserves payments while retiring cards and deleting restaurant media", async () => {
    const { sql, database } = createD1Harness();
    try {
      expect(sql.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
      const now = Date.now();
      sql.prepare(`INSERT INTO accounts (id, business_name, owner_name, owner_phone, plan, status, trial_ends_at, started_at, grace_days, created_at)
        VALUES ('account-1', 'Test Cafe', 'Amina', '03001234567', 'monthly', 'active', '2027-01-01', ?, 7, ?)`).run(now, now);
      sql.prepare(`INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt, username, role)
        VALUES ('admin-1', 'Admin', 'admin@example.test', 1, ?, ?, 'admin', 'admin')`).run(now, now);
      sql.prepare(`INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt, username, role, accountId)
        VALUES ('owner-1', 'Amina', 'owner@example.test', 1, ?, ?, 'amina', 'owner', 'account-1')`).run(now, now);
      sql.prepare(`INSERT INTO session (id, expiresAt, token, createdAt, updatedAt, userId)
        VALUES ('session-1', ?, 'owner-session-token', ?, ?, 'owner-1')`).run(now + 60_000, now, now);
      sql.prepare("INSERT INTO login_attempts (username, failure_count, window_started_at) VALUES ('amina', 1, ?)").run(now);
      sql.prepare(`INSERT INTO restaurants (id, account_id, name, slug, theme, default_language, created_at)
        VALUES ('restaurant-1', 'account-1', 'Test Cafe', 'test-cafe', '{}', 'en', ?)`).run(now);
      sql.prepare(`INSERT INTO cards (id, code, restaurant_id, table_number, status, created_at)
        VALUES ('card-1', 'ABCD2345', 'restaurant-1', 1, 'active', ?)`).run(now);
      sql.prepare(`INSERT INTO payments (id, account_id, kind, plan_at_payment, amount_rs, paid_on, created_at, updated_at)
        VALUES ('payment-1', 'account-1', 'first', 'monthly', 600, '2026-12-01', ?, ?)`).run(now, now);
      await createD1Storage(database).put("restaurants/restaurant-1/logo/image.jpg", new Uint8Array([1, 2, 3]), { contentType: "image/jpeg" });
      const app = createAdminApp();
      const environment = { DB: database } as Env;

      const mismatch = await app.request("http://localhost/accounts/account-1", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm_business_name: "Wrong Cafe" }) }, environment);
      expect(mismatch.status).toBe(409);
      expect(sql.prepare("SELECT COUNT(*) AS count FROM accounts WHERE id='account-1'").get()).toEqual({ count: 1 });

      const deleted = await app.request("http://localhost/accounts/account-1", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm_business_name: "Test Cafe" }) }, environment);
      expect(deleted.status).toBe(200);
      expect(sql.prepare("SELECT COUNT(*) AS count FROM accounts WHERE id='account-1'").get()).toEqual({ count: 0 });
      expect(sql.prepare("SELECT COUNT(*) AS count FROM restaurants WHERE account_id='account-1'").get()).toEqual({ count: 0 });
      expect(sql.prepare("SELECT status, restaurant_id FROM cards WHERE id='card-1'").get()).toEqual({ status: "retired", restaurant_id: null });
      expect(sql.prepare("SELECT account_id, business_name_snapshot FROM payments WHERE id='payment-1'").get()).toEqual({ account_id: null, business_name_snapshot: "Test Cafe" });
      expect(sql.prepare("SELECT COUNT(*) AS count FROM user WHERE accountId='account-1'").get()).toEqual({ count: 0 });
      expect(sql.prepare("SELECT COUNT(*) AS count FROM session WHERE userId='owner-1'").get()).toEqual({ count: 0 });
      expect(sql.prepare("SELECT COUNT(*) AS count FROM login_attempts WHERE username='amina'").get()).toEqual({ count: 0 });
      expect(sql.prepare("SELECT COUNT(*) AS count FROM media_objects WHERE key LIKE 'restaurants/restaurant-1/%'").get()).toEqual({ count: 0 });
      expect(sql.prepare("SELECT action FROM audit_log WHERE entity='account-1'").get()).toEqual({ action: "account.delete" });
    } finally { sql.close(); }
  });
});
