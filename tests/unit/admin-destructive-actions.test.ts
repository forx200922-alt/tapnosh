import { Hono } from "hono";
import { afterEach, describe, expect, it } from "vitest";
import { adminRoutes } from "../../src/server/admin/routes";
import { purgeExpiredRestaurants } from "../../src/server/admin/restaurant-retention";
import { recordTap } from "../../src/server/public/routes";
import { createD1Storage } from "../../src/server/lib/storage";
import type { AdminActor } from "../../src/server/admin/authentication";
import { createD1Harness } from "../helpers/d1";

const BASE_URL = "https://tapnosh.example";
const CODE = "ABCDEFGH";
const changedCode = "JKLMNPQR";

function adminApp() {
  const app = new Hono<{ Bindings: Env; Variables: { actor: AdminActor } }>();
  app.use("*", async (context, next) => {
    context.set("actor", { id: "admin-1", role: "admin", accountId: null, mustChangePassword: false });
    await next();
  });
  app.route("/admin", adminRoutes);
  return app;
}

function seed(sql: ReturnType<typeof createD1Harness>["sql"], options: { deletedAt?: number | null } = {}) {
  const now = Date.now();
  sql.prepare("INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt,role) VALUES ('admin-1','Admin','admin@example.test',1,?,?,'admin')").run(now, now);
  sql.prepare("INSERT INTO accounts (id,business_name,owner_name,owner_phone,plan,status,trial_ends_at,started_at,paid_until,grace_days,created_at) VALUES ('account-1','Cafe Ltd','Owner','03000000000','monthly','trial','2099-01-01',?,NULL,7,?)").run(now, now);
  sql.prepare("INSERT INTO restaurants (id,account_id,name,slug,created_at,deleted_at) VALUES ('restaurant-1','account-1','Test Cafe','test-cafe',?,?)").run(now, options.deletedAt ?? null);
  sql.prepare("INSERT INTO restaurants (id,account_id,name,slug,created_at) VALUES ('restaurant-2','account-1','Second Cafe','second-cafe',?)").run(now);
  sql.prepare("INSERT INTO cards (id,code,restaurant_id,table_number,chip_type,status,notes,created_at) VALUES ('card-1',?,'restaurant-1',1,'NTAG213','active','Keep note',?)").run(CODE, now);
  return now;
}

describe("admin restaurant and card actions", () => {
  let close: (() => void) | undefined;
  afterEach(() => { close?.(); close = undefined; });

  it("requires the exact restaurant name, hides deleted rows, blocks its card URL and restores it", async () => {
    const harness = createD1Harness(); close = () => harness.sql.close(); seed(harness.sql);
    const app = adminApp(); const env = { DB: harness.database, BASE_URL } as unknown as Env;
    const mismatch = await app.request("/admin/restaurants/restaurant-1", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm_name: "test cafe" }) }, env);
    expect(mismatch.status).toBe(400);
    const removed = await app.request("/admin/restaurants/restaurant-1", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm_name: "Test Cafe" }) }, env);
    expect(removed.status).toBe(200);
    expect((await app.request("/admin/restaurants", {}, env)).status).toBe(200);
    expect((await (await app.request("/admin/restaurants", {}, env)).json() as { data: { items: unknown[] } }).data.items).toHaveLength(1);
    const deleted = await (await app.request("/admin/restaurants?state=deleted", {}, env)).json() as { data: { items: unknown[] } };
    expect(deleted.data.items).toHaveLength(1);
    expect(await recordTap(env, CODE)).toBeNull();
    const dashboard = await (await app.request("/admin/dashboard", {}, env)).json() as { data: { cards_total: number; cards_active: number } };
    expect(dashboard.data).toMatchObject({ cards_total: 0, cards_active: 0 });
    const restored = await app.request("/admin/restaurants/restaurant-1/restore", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }, env);
    expect(restored.status).toBe(200);
    expect(await recordTap(env, CODE)).not.toBeNull();
  });

  it("edits validated card fields, rejects duplicate table numbers and deletes the card URL", async () => {
    const harness = createD1Harness(); close = () => harness.sql.close(); seed(harness.sql);
    const app = adminApp(); const env = { DB: harness.database, BASE_URL } as unknown as Env;
    const update = await app.request("/admin/cards/card-1", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ owner_name: "New Owner", owner_phone: "03001112222", company: "New Company", nfc_url: BASE_URL + "/t/" + changedCode, notes: "Updated note", restaurant_id: "restaurant-2", table_number: 3 }) }, env);
    expect(update.status).toBe(200);
    expect(harness.sql.prepare("SELECT code,restaurant_id,table_number,notes FROM cards WHERE id='card-1'").get()).toEqual({ code: changedCode, restaurant_id: "restaurant-2", table_number: 3, notes: "Updated note" });
    expect(harness.sql.prepare("SELECT owner_name,owner_phone,business_name FROM accounts WHERE id='account-1'").get()).toEqual({ owner_name: "New Owner", owner_phone: "03001112222", business_name: "New Company" });
    const invalid = await app.request("/admin/cards/card-1", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ owner_name: "Owner", owner_phone: "03000000000", company: "Cafe", nfc_url: "https://other.example/t/ABCDEFGH", notes: null, restaurant_id: "restaurant-2", table_number: 3 }) }, env);
    expect(invalid.status).toBe(400);
    const removed = await app.request("/admin/cards/card-1", { method: "DELETE" }, env);
    expect(removed.status).toBe(200);
    expect(await recordTap(env, changedCode)).toBeNull();
    const dashboard = await (await app.request("/admin/dashboard", {}, env)).json() as { data: { cards_total: number; cards_active: number } };
    expect(dashboard.data).toMatchObject({ cards_total: 0, cards_active: 0 });
  });

  it("purges data and all restaurant uploads only after the 30-day restore period", async () => {
    const harness = createD1Harness(); close = () => harness.sql.close();
    const deletedAt = Date.now() - 31 * 24 * 60 * 60 * 1000; seed(harness.sql, { deletedAt });
    const storage = createD1Storage(harness.database);
    await storage.put("restaurants/restaurant-1/menu/image.webp", new Uint8Array([1, 2, 3]), { contentType: "image/webp" });
    const app = adminApp(); const env = { DB: harness.database, BASE_URL } as unknown as Env;
    const restore = await app.request("/admin/restaurants/restaurant-1/restore", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }, env);
    expect(restore.status).toBe(404);
    expect(await purgeExpiredRestaurants(env, Date.now())).toBe(1);
    expect(harness.sql.prepare("SELECT id FROM restaurants WHERE id='restaurant-1'").get()).toBeUndefined();
    expect(await storage.list("restaurants/restaurant-1/")).toMatchObject({ objects: [] });
    expect(harness.sql.prepare("SELECT COUNT(*) AS count FROM accounts WHERE id='account-1'").get()).toEqual({ count: 1 });
  });
});
