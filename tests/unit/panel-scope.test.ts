import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Hono } from "hono";
import { afterEach, describe, expect, it } from "vitest";
import { panelMenuRoutes } from "../../src/server/panel/menu-routes";
import type { PanelEnvironment } from "../../src/server/panel/routes";

function createD1Harness() {
  const sql = new DatabaseSync(":memory:");
  for (const migration of [
    "0001-better-auth.sql", "0002-phase1-foundation.sql", "0003-payment-audit-fields.sql",
    "0004-complimentary-payments.sql", "0005-payment-ledger.sql", "0006-phase2-public.sql", "0007-cover-position.sql", "0008-phase3-content.sql",
  ]) {
    const contents = readFileSync(resolve(process.cwd(), "migrations", migration), "utf8");
    for (const statement of contents.split("--> statement-breakpoint")) if (statement.trim()) sql.exec(statement.trim());
  }
  const database = {
    prepare(query: string) {
      let values: unknown[] = [];
      return {
        bind(...parameters: unknown[]) { values = parameters; return this; },
        async first<T>(columnName?: string): Promise<T | null> {
          const row = sql.prepare(query).get(...values as (null | number | string | Uint8Array)[]) as Record<string, unknown> | undefined;
          if (!row) return null;
          if (columnName !== undefined) return row[columnName] as T ?? null;
          return row as T;
        },
        async all<T>() { return { results: sql.prepare(query).all(...values as (null | number | string | Uint8Array)[]) as T[], success: true, meta: { changes: 0 } }; },
        async raw<T>() {
          const statement = sql.prepare(query);
          statement.setReturnArrays(true);
          return statement.all(...values as (null | number | string | Uint8Array)[]) as T[];
        },
        async run() {
          const result = sql.prepare(query).run(...values as (null | number | string | Uint8Array)[]);
          return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
        },
      };
    },
  } as unknown as D1Database;
  return { sql, database };
}

describe("panel owner scoping", () => {
  let sql: DatabaseSync | undefined;
  afterEach(() => { sql?.close(); sql = undefined; });

  it("prevents an owner from reading or changing another account's dishes", async () => {
    const harness = createD1Harness(); sql = harness.sql;
    const now = Date.now();
    for (const accountId of ["account-a", "account-b"]) {
      sql.prepare(`INSERT INTO accounts (id, business_name, owner_name, owner_phone, plan, status, trial_ends_at, started_at, paid_until, grace_days, pack_premium, created_at)
        VALUES (?, ?, 'Owner', '03000000000', 'monthly', 'trial', '2099-01-01', ?, NULL, 7, 1, ?)`).run(accountId, accountId, now, now);
    }
    for (const [restaurantId, accountId, slug] of [["restaurant-a", "account-a", "cafe-a"], ["restaurant-b", "account-b", "cafe-b"]] as const) {
      sql.prepare("INSERT INTO restaurants (id, account_id, name, slug, created_at) VALUES (?, ?, ?, ?, ?)").run(restaurantId, accountId, slug, slug, now);
      sql.prepare("INSERT INTO menu_categories (id, restaurant_id, name_en, name_ru, sort, created_at, updated_at) VALUES (?, ?, 'Main', '', 0, ?, ?)").run(`category-${accountId}`, restaurantId, now, now);
      sql.prepare(`INSERT INTO dishes (id, restaurant_id, category_id, name_en, name_ru, description_en, description_ru, price_rs, tags, best_seller, available, sort, created_at, updated_at)
        VALUES (?, ?, ?, 'Dish', '', '', '', 500, '[]', 0, 1, 0, ?, ?)`)
        .run(`dish-${accountId}`, restaurantId, `category-${accountId}`, now, now);
    }
    const app = new Hono<PanelEnvironment>();
    app.use("*", async (context, next) => { context.set("actor", { id: "owner-a", role: "owner", accountId: "account-a", mustChangePassword: false }); await next(); });
    app.route("/restaurants", panelMenuRoutes);

    const read = await app.request("/restaurants/restaurant-b/menu", {}, { DB: harness.database } as Env);
    const change = await app.request("/restaurants/restaurant-b/dishes/dish-account-b/availability", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value: false }) }, { DB: harness.database } as Env);

    expect(read.status).toBe(404);
    expect(change.status).toBe(404);
    expect(sql.prepare("SELECT available FROM dishes WHERE id = 'dish-account-b'").get()).toEqual({ available: 1 });
  });
});
