import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { app } from "../../src/server";

function createD1Harness() {
  const sql = new DatabaseSync(":memory:");
  for (const migration of [
    "0001-better-auth.sql", "0002-phase1-foundation.sql", "0003-payment-audit-fields.sql",
    "0004-complimentary-payments.sql", "0005-payment-ledger.sql", "0006-phase2-public.sql", "0007-cover-position.sql", "0008-phase3-content.sql", "0009-phase5-spin-riddles.sql",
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
        async all<T>(): Promise<{ results: T[]; success: boolean; meta: Record<string, unknown> }> {
          return { results: sql.prepare(query).all(...values as (null | number | string | Uint8Array)[]) as T[], success: true, meta: { changes: 0 } };
        },
        async run() {
          const result = sql.prepare(query).run(...values as (null | number | string | Uint8Array)[]);
          return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
        },
        async raw<T>(): Promise<T[]> {
          const statement = sql.prepare(query);
          statement.setReturnArrays(true);
          return statement.all(...values as (null | number | string | Uint8Array)[]) as T[];
        },
      };
    },
    async batch(statements: Array<{ run(): Promise<unknown> }>) {
      sql.exec("BEGIN");
      try { const results = await Promise.all(statements.map((statement) => statement.run())); sql.exec("COMMIT"); return results; }
      catch (error) { sql.exec("ROLLBACK"); throw error; }
    },
  } as unknown as D1Database;
  return { sql, database };
}

const ENV = {
  BASE_URL: "https://tapnosh.example",
  ENVIRONMENT: "local",
  BETTER_AUTH_SECRET: "test-auth-secret-with-32-characters-minimum",
  CHIP_KEY: "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY",
  TURNSTILE_SECRET_KEY: "test-turnstile",
  MEDIA: {} as R2Bucket,
} as unknown as Env;

function seedRestaurant(sql: DatabaseSync, status = "trial") {
  const now = Date.now();
  sql.prepare(`INSERT INTO accounts (id, business_name, owner_name, owner_phone, plan, status, trial_ends_at, started_at, paid_until, grace_days, pack_basic, pack_premium, pack_advanced, created_at)
    VALUES ('account-1', 'Cafe Noor', 'Amina', '+923001234567', 'monthly', ?, '2099-01-01', ?, NULL, 7, 1, 0, 0, ?)`).run(status, now, now);
  sql.prepare(`INSERT INTO restaurants (id, account_id, name, slug, address, lat, lng, radius_m, theme, default_language, social, contact, hours, wifi_name, wifi_password, blocks, created_at)
    VALUES ('01HF0000000000000000000001', 'account-1', 'Cafe Noor', 'cafe-noor', 'Main Street', 33.123456, 73.123456, 100,
    '{"background":"#0E1A2B","button":"#D99A2B","accent":"#F0B54A"}', 'en', '[]',
    '{"phone":"+923001234567","map_url":"https://www.google.com/maps/search/?api=1&query=33.123456,73.123456"}',
    NULL, 'Cafe Noor Guest', 'coffee-secret',
    '[{"key":"google_review","enabled":true},{"key":"wifi","enabled":true},{"key":"pic_menu","enabled":true},{"key":"menu","enabled":true},{"key":"daily_spin","enabled":true}]', ?)`).run(now);
  sql.prepare("INSERT INTO cards (id, code, restaurant_id, table_number, status, created_at) VALUES ('card-1', 'ABCD2345', '01HF0000000000000000000001', 5, 'active', ?)").run(now);
  sql.prepare("INSERT INTO pic_menu_images (id, restaurant_id, key_480, key_960, sort, created_at) VALUES ('pic-1', '01HF0000000000000000000001', 'restaurants/01HF0000000000000000000001/pic_menu/01HF0000000000000000000002-480.webp', 'restaurants/01HF0000000000000000000001/pic_menu/01HF0000000000000000000003-960.webp', 1, ?)").run(now);
}

describe("Phase 2 public API", () => {
  let sql: DatabaseSync | undefined;
  afterEach(() => { sql?.close(); sql = undefined; });

  it("filters config by packs and does not return restaurant coordinates", async () => {
    const harness = createD1Harness(); sql = harness.sql; seedRestaurant(sql);
    const response = await app.request("/api/public/restaurants/cafe-noor?t=999&c=ABCD2345", {}, { ...ENV, DB: harness.database });
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(body).not.toContain("33.123456");
    expect(body).not.toContain("73.123456");
    expect(body).toContain("Cafe Noor");
    const parsed = JSON.parse(body) as { data: { restaurant: { tableNumber: number; blocks: Array<{ key: string }>; picMenu: unknown[]; wifi: { password: string } | null; contact: { map_url: string } } } };
    expect(parsed.data.restaurant.tableNumber).toBe(5);
    expect(parsed.data.restaurant.blocks.map((block) => block.key)).toEqual(["google_review", "wifi", "pic_menu"]);
    expect(parsed.data.restaurant.picMenu).toHaveLength(1);
    expect(parsed.data.restaurant.wifi?.password).toBe("coffee-secret");
    expect(parsed.data.restaurant.contact.map_url).not.toContain("33.123456");
  });

  it("returns only paused status after the trial expires", async () => {
    const harness = createD1Harness(); sql = harness.sql; seedRestaurant(sql, "paused");
    sql.prepare("UPDATE accounts SET trial_ends_at = '2020-01-01' WHERE id = 'account-1'").run();
    const response = await app.request("/api/public/restaurants/cafe-noor?c=ABCD2345", {}, { ...ENV, DB: harness.database });
    expect(await response.json()).toEqual({ data: { status: "paused" } });
  });

  it("computes the opening chip on the server in Pakistan time", async () => {
    const harness = createD1Harness(); sql = harness.sql; seedRestaurant(sql);
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-01-12T12:00:00.000Z"));
    const allDayHours = Object.fromEntries(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
      .map((day) => [day, { closed: false, open: "00:00", close: "23:59" }]));
    sql.prepare("UPDATE restaurants SET hours = ? WHERE id = '01HF0000000000000000000001'").run(JSON.stringify(allDayHours));
    try {
      const response = await app.request("/api/public/restaurants/cafe-noor", {}, { ...ENV, DB: harness.database });
      const parsed = await response.json() as { data: { restaurant: { openStatus: { open: boolean; closesAt?: string } } } };
      expect(parsed.data.restaurant.openStatus).toEqual({ open: true, closesAt: "11:59 PM" });
    } finally { vi.useRealTimers(); }
  });

  it("issues a device token but persists only its hash, then deduplicates tap events", async () => {
    const harness = createD1Harness(); sql = harness.sql; seedRestaurant(sql);
    const bootstrap = await app.request("/api/public/device", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }, { ...ENV, DB: harness.database });
    const device = await bootstrap.json() as { data: { token: string } };
    expect(bootstrap.headers.get("set-cookie")).toContain("HttpOnly; Secure; SameSite=Lax");
    const row = sql.prepare("SELECT token_hash FROM devices").get() as { token_hash: string };
    expect(row.token_hash).not.toBe(device.data.token);

    const headers = { Cookie: `tn_device=${device.data.token}` };
    const first = await app.request("/t/ABCD2345", { headers }, { ...ENV, DB: harness.database });
    const second = await app.request("/t/ABCD2345", { headers }, { ...ENV, DB: harness.database });
    expect(first.status).toBe(302);
    expect(first.headers.get("location")).toBe("https://tapnosh.example/r/cafe-noor?t=5&c=ABCD2345");
    expect(second.status).toBe(302);
    expect(sql.prepare("SELECT COUNT(*) AS n FROM events WHERE type='tap'").get()).toEqual({ n: 1 });
  });

  it("discards event metadata so coordinates cannot enter the event table", async () => {
    const harness = createD1Harness(); sql = harness.sql; seedRestaurant(sql);
    const bootstrap = await app.request("/api/public/device", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }, { ...ENV, DB: harness.database });
    const { data } = await bootstrap.json() as { data: { token: string } };
    const response = await app.request("/api/public/events", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.token}` },
      body: JSON.stringify({ restaurant_slug: "cafe-noor", card_code: "ABCD2345", type: "page_open", meta: { lat: 33.123456, lng: 73.123456, accuracy_m: 10 } }),
    }, { ...ENV, DB: harness.database });
    expect(response.status).toBe(201);
    expect(sql.prepare("SELECT meta FROM events WHERE type='page_open'").get()).toEqual({ meta: null });
  });

  it("records only an allowed game name and rejects a game outside the selected Premium pair", async () => {
    const harness = createD1Harness(); sql = harness.sql; seedRestaurant(sql);
    sql.prepare("UPDATE accounts SET pack_premium = 1 WHERE id = 'account-1'").run();
    sql.prepare("UPDATE restaurants SET blocks = ?, games_enabled = ? WHERE id = '01HF0000000000000000000001'").run(
      JSON.stringify([{ key: "games", enabled: true }, { key: "kids_corner", enabled: true }]), JSON.stringify(["sky-shooter", "block-drop"]),
    );
    const bootstrap = await app.request("/api/public/device", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }, { ...ENV, DB: harness.database });
    const { data } = await bootstrap.json() as { data: { token: string } };
    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${data.token}` };
    const allowed = await app.request("/api/public/events", { method: "POST", headers, body: JSON.stringify({ restaurant_slug: "cafe-noor", card_code: "ABCD2345", type: "game_play", meta: { game: "sky-shooter" } }) }, { ...ENV, DB: harness.database });
    expect(allowed.status).toBe(201);
    expect(sql.prepare("SELECT meta FROM events WHERE type='game_play'").get()).toEqual({ meta: '{"game":"sky-shooter"}' });
    const rejected = await app.request("/api/public/events", { method: "POST", headers, body: JSON.stringify({ restaurant_slug: "cafe-noor", card_code: "ABCD2345", type: "game_play", meta: { game: "snake" } }) }, { ...ENV, DB: harness.database });
    expect(rejected.status).toBe(403);
  });

  it("verifies Turnstile once per browser session before toggling hearts", async () => {
    const harness = createD1Harness(); sql = harness.sql; seedRestaurant(sql);
    const now = Date.now();
    sql.prepare("UPDATE accounts SET pack_premium = 1 WHERE id = 'account-1'").run();
    sql.prepare("INSERT INTO menu_categories (id, restaurant_id, name_en, name_ru, sort, created_at, updated_at) VALUES ('category-1', '01HF0000000000000000000001', 'Main', '', 0, ?, ?)").run(now, now);
    sql.prepare(`INSERT INTO dishes (id, restaurant_id, category_id, name_en, name_ru, description_en, description_ru, price_rs, tags, best_seller, available, sort, created_at, updated_at)
      VALUES ('dish-1', '01HF0000000000000000000001', 'category-1', 'Rice', '', '', '', 400, '[]', 0, 1, 0, ?, ?)`)
      .run(now, now);
    const bootstrap = await app.request("/api/public/device", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }, { ...ENV, DB: harness.database });
    const { data } = await bootstrap.json() as { data: { token: string } };
    const originalFetch = globalThis.fetch;
    let verificationCount = 0;
    vi.stubGlobal("fetch", async () => { verificationCount += 1; return Response.json({ success: true }); });
    try {
      const first = await app.request("/api/public/dishes/dish-1/heart", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.token}` }, body: JSON.stringify({ turnstile: "challenge-token" }) }, { ...ENV, DB: harness.database });
      const sessionCookie = first.headers.get("set-cookie")?.match(/tn_heart_session=([^;]+)/u)?.[1];
      expect(first.status).toBe(200);
      expect(sessionCookie).toBeTruthy();
      const second = await app.request("/api/public/dishes/dish-1/heart", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.token}`, Cookie: `tn_heart_session=${sessionCookie}` }, body: "{}" }, { ...ENV, DB: harness.database });
      expect(second.status).toBe(200);
      expect(verificationCount).toBe(1);
      expect(sql.prepare("SELECT COUNT(*) AS count FROM dish_hearts WHERE dish_id='dish-1'").get()).toEqual({ count: 0 });
    } finally { vi.stubGlobal("fetch", originalFetch); }
  });
});
