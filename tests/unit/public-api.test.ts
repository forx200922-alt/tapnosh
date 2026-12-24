import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { app } from "../../src/server";
import { hashDeviceToken } from "../../src/server/public/device";

function createD1Harness() {
  const sql = new DatabaseSync(":memory:");
  for (const migration of [
    "0001-better-auth.sql", "0002-phase1-foundation.sql", "0003-payment-audit-fields.sql",
    "0004-complimentary-payments.sql", "0005-payment-ledger.sql", "0006-phase2-public.sql", "0007-cover-position.sql", "0008-phase3-content.sql", "0009-phase5-spin-riddles.sql", "0010-phase6-trivia.sql", "0011-phase7-public-rate-limits.sql", "0012-media-d1-fallback.sql", "0013-plans-addons-billing.sql", "0014-account-all-features.sql", "0015-payment-method.sql", "0016-cover-zoom.sql", "0017-billing-anniversary.sql", "0018-account-card-count.sql", "0019-trial-coverage-cache.sql", "0020-feature-overrides.sql", "0021-addon-active.sql", "0022-pack-selection.sql", "0023-addon-prices.sql", "0024-support-whatsapp.sql", "0025-admin-settings.sql", "0026-landing-page.sql", "0027-restaurant-soft-delete.sql", "0028-support-inbox.sql", "0029-account-delete.sql", "0030-restaurant-menu-mode.sql", "0031-restaurant-feedback.sql", "0032-game-phase4.sql", "0033-trivia-configuration.sql", "0034-trivia-leaderboards.sql",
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
function turnstileSuccess() { vi.stubGlobal("fetch", async () => Response.json({ success: true })); }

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
  afterEach(() => { vi.unstubAllGlobals(); sql?.close(); sql = undefined; });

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

  it("returns a neutral paused page config after the trial expires", async () => {
    const harness = createD1Harness(); sql = harness.sql; seedRestaurant(sql, "paused");
    sql.prepare("UPDATE accounts SET trial_ends_at = '2020-01-01', status = 'paused' WHERE id = 'account-1'").run();
    const response = await app.request("/api/public/restaurants/cafe-noor?c=ABCD2345", {}, { ...ENV, DB: harness.database });
    expect(await response.json()).toMatchObject({ data: { status: "paused", reason: "blocked", whatsappUrl: null, restaurant: { name: "Cafe Noor", logoUrl: null } } });
  });

  it("serves the diner shell when optional image preloading fails", async () => {
    const assets = { fetch: async () => new Response("<html>Page shell</html>", { headers: { "Content-Type": "text/html" } }) } as unknown as Fetcher;
    const brokenDb = { prepare() { throw new Error("Database unavailable"); } } as unknown as D1Database;
    const response = await app.request("/r/cafe-noor", {}, { ...ENV, DB: brokenDb, ASSETS: assets });
    expect(response.status).toBe(200);
    expect(response.headers.get("link")).toBeNull();
    expect(await response.text()).toContain("Page shell");
  });

  it.each([undefined, "https://tapnosh.example"])("serves branding URLs on the request origin with BASE_URL %s", async (baseUrl) => {
    const harness = createD1Harness(); sql = harness.sql; seedRestaurant(sql);
    sql.prepare("UPDATE restaurants SET cover_key = ? WHERE slug = 'cafe-noor'")
      .run("restaurants/01HF0000000000000000000001/cover-test.webp");
    const response = await app.request("https://local.example/api/public/restaurants/cafe-noor", {}, { ...ENV, BASE_URL: baseUrl, DB: harness.database });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { restaurant: {
      coverUrl: "https://local.example/img/restaurants/01HF0000000000000000000001/cover-test.webp",
    } } });
  });

  it("preloads a live diner cover before the app starts and omits it for paused pages", async () => {
    const harness = createD1Harness(); sql = harness.sql; seedRestaurant(sql);
    const coverKey = "restaurants/01HF0000000000000000000001/cover-test.webp";
    const logoKey = "restaurants/01HF0000000000000000000001/logo-test.webp";
    sql.prepare("UPDATE restaurants SET cover_key = ?, logo_key = ? WHERE slug = 'cafe-noor'").run(coverKey, logoKey);
    const assets = { fetch: async () => new Response("<!doctype html><html><body><div id=\\\"root\\\"></div></body></html>", { headers: { "Content-Type": "text/html; charset=utf-8", ETag: '\"asset\"' } }) } as unknown as Fetcher;
    const live = await app.request("/r/cafe-noor", {}, { ...ENV, DB: harness.database, ASSETS: assets });
    expect(live.status).toBe(200);
    const preloadLinks = live.headers.get("link") ?? "";
    expect(preloadLinks).toContain("</img/restaurants/01HF0000000000000000000001/cover-test.webp>; rel=preload; as=image; fetchpriority=high");
    expect(preloadLinks).toContain("</img/restaurants/01HF0000000000000000000001/logo-test.webp>; rel=preload; as=image; fetchpriority=high");
    expect(live.headers.get("cache-control")).toBe("no-store");
    expect(live.headers.get("etag")).toBeNull();

    sql.prepare("UPDATE accounts SET trial_ends_at = '2020-01-01' WHERE id = 'account-1'").run();
    const paused = await app.request("/r/cafe-noor", {}, { ...ENV, DB: harness.database, ASSETS: assets });
    expect(paused.status).toBe(200);
    expect(paused.headers.get("link")).toBeNull();
  });

  it("blocks at request time after the handover due date and grace window", async () => {
    const harness = createD1Harness(); sql = harness.sql; seedRestaurant(sql);
    sql.prepare("UPDATE accounts SET trial_enabled = 0, handover_on = '2026-01-31', trial_ends_at = '2026-01-30', paid_until = NULL WHERE id = 'account-1'").run();
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-02-07T12:00:00.000Z"));
      const grace = await app.request("/api/public/restaurants/cafe-noor", {}, { ...ENV, DB: harness.database });
      expect((await grace.json() as { data: { status: string } }).data.status).toBe("unpaid");
      vi.setSystemTime(new Date("2026-02-08T12:00:00.000Z"));
      const blocked = await app.request("/api/public/restaurants/cafe-noor", {}, { ...ENV, DB: harness.database });
      expect((await blocked.json() as { data: { status: string } }).data.status).toBe("paused");
    } finally { vi.useRealTimers(); }
  });

  it("accepts public help messages and throttles the sixth message from one IP", async () => {
    const harness = createD1Harness(); sql = harness.sql; turnstileSuccess();
    const submit = () => {
      const form = new FormData();
      form.set("name", "Amina"); form.set("restaurant_name", "Cafe Noor"); form.set("email", "amina@example.com");
      form.set("subject", "Help with my menu"); form.set("message", "Please help me update the menu on my restaurant page."); form.set("turnstile", "test-token");
      return app.request("/api/public/support", { method: "POST", headers: { Origin: "http://localhost", "cf-connecting-ip": "203.0.113.19" }, body: form }, { ...ENV, DB: harness.database });
    };
    const first = await submit();
    expect(first.status).toBe(201);
    expect(harness.sql.prepare("SELECT name, restaurant_name, restaurant_id, email, status FROM support_messages").get()).toMatchObject({ name: "Amina", restaurant_name: "Cafe Noor", restaurant_id: null, email: "amina@example.com", status: "new" });
    for (let index = 0; index < 4; index += 1) expect((await submit()).status).toBe(201);
    const throttled = await submit();
    expect(throttled.status).toBe(429);
    expect(harness.sql.prepare("SELECT COUNT(*) AS count FROM support_messages").get()).toEqual({ count: 5 });
  });

  it("stores feedback with the card's table number and rate-limits the same device", async () => {
    const harness = createD1Harness(); sql = harness.sql; turnstileSuccess(); seedRestaurant(sql);
    const deviceResponse = await app.request("/api/public/device", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost" }, body: JSON.stringify({ turnstile: "test-token" }) }, { ...ENV, DB: harness.database });
    const { data: { token } } = await deviceResponse.json() as { data: { token: string } };
    const submit = () => app.request("/api/public/feedback", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost", Authorization: `Bearer ${token}` }, body: JSON.stringify({ restaurant_slug: "cafe-noor", card_code: "ABCD2345", rating: 5, message: "The food and service were lovely.", name: "Amina", turnstile: "test-token" }) }, { ...ENV, DB: harness.database });
    const first = await submit();
    expect(first.status).toBe(201);
    expect(harness.sql.prepare("SELECT rating, message, name, table_number FROM restaurant_feedback").get()).toMatchObject({ rating: 5, message: "The food and service were lovely.", name: "Amina", table_number: 5 });
    expect((await submit()).status).toBe(429);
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

  it("redirects card taps without writing state from a GET request", async () => {
    const harness = createD1Harness(); sql = harness.sql; seedRestaurant(sql);
    const first = await app.request("/t/ABCD2345", {}, { ...ENV, DB: harness.database });
    const second = await app.request("/t/ABCD2345", {}, { ...ENV, DB: harness.database });
    expect(first.status).toBe(302);
    expect(first.headers.get("location")).toBe("https://tapnosh.example/r/cafe-noor?t=5&c=ABCD2345");
    expect(second.status).toBe(302);
    expect(sql.prepare("SELECT COUNT(*) AS n FROM events WHERE type='tap'").get()).toEqual({ n: 0 });
    expect(sql.prepare("SELECT COUNT(*) AS n FROM devices").get()).toEqual({ n: 0 });
  });

  it("discards event metadata so coordinates cannot enter the event table", async () => {
    const harness = createD1Harness(); sql = harness.sql; seedRestaurant(sql);
    turnstileSuccess();
    const bootstrap = await app.request("/api/public/device", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost" }, body: JSON.stringify({ turnstile: "valid" }) }, { ...ENV, DB: harness.database });
    const { data } = await bootstrap.json() as { data: { token: string } };
    const response = await app.request("/api/public/events", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.token}`, Origin: "http://localhost" },
      body: JSON.stringify({ restaurant_slug: "cafe-noor", card_code: "ABCD2345", type: "page_open", turnstile: "valid", meta: { lat: 33.123456, lng: 73.123456, accuracy_m: 10 } }),
    }, { ...ENV, DB: harness.database });
    expect(response.status).toBe(201);
    expect(sql.prepare("SELECT meta FROM events WHERE type='page_open'").get()).toEqual({ meta: null });
  });

  it("records only an allowed game name and rejects a game outside the selected Premium pair", async () => {
    const harness = createD1Harness(); sql = harness.sql; seedRestaurant(sql);
    turnstileSuccess();
    sql.prepare("UPDATE accounts SET pack_premium = 1 WHERE id = 'account-1'").run();
    sql.prepare("UPDATE restaurants SET menu_mode = 'digital' WHERE id = '01HF0000000000000000000001'").run();
    sql.prepare("UPDATE restaurants SET blocks = ?, games_enabled = ? WHERE id = '01HF0000000000000000000001'").run(
      JSON.stringify([{ key: "games", enabled: true }, { key: "kids_corner", enabled: true }]), JSON.stringify(["sky-shooter", "block-drop"]),
    );
    const bootstrap = await app.request("/api/public/device", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost" }, body: JSON.stringify({ turnstile: "valid" }) }, { ...ENV, DB: harness.database });
    const { data } = await bootstrap.json() as { data: { token: string } };
    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${data.token}`, Origin: "http://localhost" };
    const allowed = await app.request("/api/public/events", { method: "POST", headers, body: JSON.stringify({ restaurant_slug: "cafe-noor", card_code: "ABCD2345", type: "game_play", meta: { game: "sky-shooter" }, turnstile: "valid" }) }, { ...ENV, DB: harness.database });
    expect(allowed.status).toBe(201);
    expect(sql.prepare("SELECT meta FROM events WHERE type='game_play'").get()).toEqual({ meta: '{"game":"sky-shooter"}' });
    const rejected = await app.request("/api/public/events", { method: "POST", headers, body: JSON.stringify({ restaurant_slug: "cafe-noor", card_code: "ABCD2345", type: "game_play", meta: { game: "snake" }, turnstile: "valid" }) }, { ...ENV, DB: harness.database });
    expect(rejected.status).toBe(403);
  });

  it("toggles and reads hearts without Turnstile for an authenticated device", async () => {
    const harness = createD1Harness(); sql = harness.sql; seedRestaurant(sql);
    const now = Date.now();
    sql.prepare("UPDATE accounts SET pack_premium = 1 WHERE id = 'account-1'").run();
    sql.prepare("UPDATE restaurants SET menu_mode = 'digital' WHERE id = '01HF0000000000000000000001'").run();
    sql.prepare("INSERT INTO menu_categories (id, restaurant_id, name_en, name_ru, sort, created_at, updated_at) VALUES ('category-1', '01HF0000000000000000000001', 'Main', '', 0, ?, ?)").run(now, now);
    sql.prepare(`INSERT INTO dishes (id, restaurant_id, category_id, name_en, name_ru, description_en, description_ru, price_rs, tags, best_seller, available, sort, created_at, updated_at)
      VALUES ('dish-1', '01HF0000000000000000000001', 'category-1', 'Rice', '', '', '', 400, '[]', 0, 1, 0, ?, ?)`)
      .run(now, now);
    const bootstrap = await app.request("/api/public/heart-device", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost" }, body: "{}" }, { ...ENV, DB: harness.database });
    expect(bootstrap.status).toBe(200);
    const { data } = await bootstrap.json() as { data: { token: string } };
    const originalFetch = globalThis.fetch;
    let verificationCount = 0;
    vi.stubGlobal("fetch", async () => { verificationCount += 1; return Response.json({ success: true }); });
    try {
      const first = await app.request("/api/public/dishes/dish-1/heart", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.token}`, Origin: "http://localhost" }, body: "{}" }, { ...ENV, DB: harness.database });
      expect(first.status, JSON.stringify(await first.clone().json())).toBe(200);
      const mine = await app.request("/api/public/hearts/mine", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.token}`, Origin: "http://localhost" }, body: JSON.stringify({ restaurant_slug: "cafe-noor" }) }, { ...ENV, DB: harness.database });
      expect(await mine.json()).toEqual({ data: { dishIds: ["dish-1"] } });
      const second = await app.request("/api/public/dishes/dish-1/heart", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.token}`, Origin: "http://localhost" }, body: "{}" }, { ...ENV, DB: harness.database });
      expect(second.status).toBe(200);
      expect(verificationCount).toBe(0);
      expect(sql.prepare("SELECT COUNT(*) AS count FROM dish_hearts WHERE dish_id='dish-1'").get()).toEqual({ count: 0 });
    } finally { vi.stubGlobal("fetch", originalFetch); }
  });

  it("rejects public writes with a missing or mismatched Origin", async () => {
    const harness = createD1Harness(); sql = harness.sql;
    const missing = await app.request("/api/public/device", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ turnstile: "valid" }) }, { ...ENV, DB: harness.database });
    const mismatched = await app.request("/api/public/device", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://attacker.example" }, body: JSON.stringify({ turnstile: "valid" }) }, { ...ENV, DB: harness.database });
    expect(missing.status).toBe(403); expect(mismatched.status).toBe(403);
    expect(sql.prepare("SELECT COUNT(*) AS count FROM public_rate_limits").get()).toEqual({ count: 0 });
    const login = await app.request("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://attacker.example" }, body: "{}" }, { ...ENV, DB: harness.database });
    expect(login.status).toBe(403);
  });

  it("rate limits public writes per IP without storing the raw IP", async () => {
    const harness = createD1Harness(); sql = harness.sql;
    let last: Response | undefined;
    for (let index = 0; index < 121; index += 1) {
      last = await app.request("/api/public/device", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost", "cf-connecting-ip": "198.51.100.29" }, body: "{}" }, { ...ENV, DB: harness.database });
    }
    expect(last?.status).toBe(429);
    expect(last?.headers.get("retry-after")).toBeTruthy();
    const bucket = sql.prepare("SELECT bucket_key, request_count FROM public_rate_limits").get() as { bucket_key: string; request_count: number };
    expect(bucket.bucket_key).not.toContain("198.51.100.29"); expect(bucket.request_count).toBe(121);
  });

  it("rate limits bootstrap writes per device token hash", async () => {
    const harness = createD1Harness(); sql = harness.sql;
    turnstileSuccess();
    const token = "Abcdefghijklmnopqrstuv";
    let last: Response | undefined;
    for (let index = 0; index < 121; index += 1) {
      last = await app.request("/api/public/device", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost", "cf-connecting-ip": `198.51.100.${index % 2}` }, body: JSON.stringify({ token, turnstile: "valid" }) }, { ...ENV, DB: harness.database });
    }
    expect(last?.status).toBe(429);
    const buckets = sql.prepare("SELECT bucket_key, request_count FROM public_rate_limits").all() as Array<{ bucket_key: string; request_count: number }>;
    expect(buckets.some(({ request_count }) => request_count === 121)).toBe(true);
    expect(JSON.stringify(buckets)).not.toContain(token);
  }, 15_000);

  it("rejects public writes that omit a Turnstile token", async () => {
    const harness = createD1Harness(); sql = harness.sql;
    const paths = ["/api/public/device", "/api/public/events", "/api/public/spin", "/api/public/vouchers/voucher-1/redeem", "/api/public/riddle/answer", "/api/public/trivia/join", "/api/public/trivia/room-1/start", "/api/public/trivia/room-1/answer", "/api/public/trivia/solo", "/api/public/trivia/solo/score"];
    for (const path of paths) {
      const response = await app.request(path, { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost" }, body: "{}" }, { ...ENV, DB: harness.database });
      expect(response.status, path).toBe(400);
    }
  });

  it("rejects an invalid Turnstile token on device bootstrap", async () => {
    const harness = createD1Harness(); sql = harness.sql;
    vi.stubGlobal("fetch", async () => Response.json({ success: false }));
    const response = await app.request("/api/public/device", { method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost" }, body: JSON.stringify({ turnstile: "invalid" }) }, { ...ENV, DB: harness.database });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: "turnstile_failed" } });
    expect(sql.prepare("SELECT COUNT(*) AS count FROM devices").get()).toEqual({ count: 0 });
  });

  it("does not log coordinates from a failing request path", async () => {
    const logger = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const harness = createD1Harness(); sql = harness.sql;
    const now = Date.now(); const token = "Abcdefghijklmnopqrstuv";
    harness.sql.prepare("INSERT INTO devices (id, token_hash, first_seen, last_seen) VALUES ('device-1', ?, ?, ?)").run(await hashDeviceToken(token), now, now);
    const originalPrepare = harness.database.prepare.bind(harness.database);
    const failingDatabase = { ...harness.database, prepare(query: string) { if (query.includes("FROM trivia_rooms WHERE id = ?")) throw new Error("fixture failure"); return originalPrepare(query); } } as D1Database;
    try {
      const response = await app.request("/api/public/trivia/33.123456,73.123456/state?playerId=x", { headers: { Cookie: `tn_device=${token}` } }, { ...ENV, DB: failingDatabase });
      expect(response.status).toBe(404);
      expect(JSON.stringify(logger.mock.calls)).not.toContain("33.123456");
      expect(JSON.stringify(logger.mock.calls)).not.toContain("73.123456");
    } finally { logger.mockRestore(); }
  });
});
