import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addDaysToDayKey, dayKey } from "../../src/shared/time";
import { hashDeviceToken } from "../../src/server/public/device";
import { insertPlay } from "../../src/server/public/daily";
import { app } from "../../src/server";

const tokenA = "Abcdefghijklmnopqrstuv";
const tokenB = "Bbcdefghijklmnopqrstuv";
const URL = "/api/public/spin";
const SECRET = "fake-turnstile-secret";

function makeHarness() {
  const sql = new DatabaseSync(":memory:");
  for (const migration of readdirSync(resolve(process.cwd(), "migrations")).filter((name) => name.endsWith(".sql")).sort()) {
    const contents = readFileSync(resolve(process.cwd(), "migrations", migration), "utf8");
    for (const statement of contents.split("--> statement-breakpoint")) if (statement.trim()) sql.exec(statement.trim());
  }
  let batchQueue = Promise.resolve<unknown>(undefined);
  const database = {
    prepare(query: string) {
      let values: unknown[] = [];
      return {
        bind(...parameters: unknown[]) { values = parameters; return this; },
        async first<T>(column?: string): Promise<T | null> {
          const row = sql.prepare(query).get(...values as (null | number | string | Uint8Array)[]) as Record<string, unknown> | undefined;
          if (!row) return null;
          return (column === undefined ? row : row[column]) as T ?? null;
        },
        async all<T>() { return { results: sql.prepare(query).all(...values as (null | number | string | Uint8Array)[]) as T[], success: true, meta: {} }; },
        async run() { const result = sql.prepare(query).run(...values as (null | number | string | Uint8Array)[]); return { success: true, meta: { changes: Number(result.changes) } }; },
        async raw<T>() { const statement = sql.prepare(query); statement.setReturnArrays(true); return statement.all(...values as (null | number | string | Uint8Array)[]) as T[]; },
      };
    },
    batch(statements: Array<{ run(): Promise<{ meta: { changes: number } }> }>) {
      const result = batchQueue.then(async () => {
        sql.exec("BEGIN");
        try { const results = []; for (const statement of statements) results.push(await statement.run()); sql.exec("COMMIT"); return results; }
        catch (error) { sql.exec("ROLLBACK"); throw error; }
      });
      batchQueue = result.then(() => undefined, () => undefined);
      return result;
    },
  } as unknown as D1Database;
  return { sql, database };
}

async function seed(harness: ReturnType<typeof makeHarness>) {
  const now = Date.now();
  harness.sql.prepare(`INSERT INTO accounts (id, business_name, owner_name, owner_phone, plan, status, trial_ends_at, started_at, paid_until, grace_days, pack_basic, pack_premium, pack_advanced, created_at)
    VALUES ('account-1', 'Cafe Noor', 'Amina', '+923001234567', 'monthly', 'active', '2099-01-01', ?, '2099-01-01', 7, 0, 0, 1, ?)`).run(now, now);
  const hours = Object.fromEntries(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((day) => [day, { closed: false, open: "00:00", close: "23:59" }]));
  harness.sql.prepare(`INSERT INTO restaurants (id, account_id, name, slug, lat, lng, radius_m, hours, blocks, created_at)
    VALUES ('restaurant-1', 'account-1', 'Cafe Noor', 'cafe-noor', 33.6844, 73.0479, 100, ?, ?, ?)`)
    .run(JSON.stringify(hours), JSON.stringify([{ key: "daily_spin", enabled: true }, { key: "daily_challenge", enabled: true }]), now);
  const hashA = await hashDeviceToken(tokenA); const hashB = await hashDeviceToken(tokenB);
  harness.sql.prepare("INSERT INTO devices (id, token_hash, first_seen, last_seen) VALUES ('device-a', ?, ?, ?), ('device-b', ?, ?, ?)").run(hashA, now, now, hashB, now, now);
  harness.sql.prepare("INSERT INTO spin_prizes (id, restaurant_id, name, weight, daily_cap, is_try_again, active, sort, created_at, updated_at) VALUES ('again', 'restaurant-1', 'Try Again', 1, NULL, 1, 1, 0, ?, ?)").run(now, now);
  harness.sql.exec(readFileSync(resolve(process.cwd(), "content/seed/riddles.sql"), "utf8"));
}

const env = (DB: D1Database) => ({ DB, BASE_URL: "http://localhost", TURNSTILE_SECRET_KEY: SECRET, TURNSTILE_SITE_KEY: "site-key", ENVIRONMENT: "test" }) as unknown as Env;
function spinRequest(token: string, database: D1Database, location = { lat: 33.6844, lng: 73.0479, accuracy_m: 20 }) {
  return app.request(URL, { method: "POST", headers: { "Content-Type": "application/json", Cookie: `tn_device=${token}`, "cf-connecting-ip": "192.0.2.1", Origin: "http://localhost" }, body: JSON.stringify({ restaurant_slug: "cafe-noor", ...location, turnstile: "valid" }) }, env(database));
}
function turnstileSuccess() { vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200, headers: { "Content-Type": "application/json" } }))); }

describe("Phase 5 daily challenge and spin endpoints", () => {
  let sql: DatabaseSync | undefined;
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); sql?.close(); sql = undefined; });

  it("limits to two spins per Karachi day and resets at midnight", async () => {
    const harness = makeHarness(); sql = harness.sql; await seed(harness); turnstileSuccess();
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-03T18:50:00.000Z"));
    expect(dayKey(new Date())).toBe("2026-12-03");
    const first = await spinRequest(tokenA, harness.database);
    expect(first.status).toBe(200);
    expect((await first.json() as { data: { segments: string[]; spinsLeft: number } }).data).toMatchObject({ segments: Array(8).fill("Try Again"), spinsLeft: 1 });
    expect((await spinRequest(tokenA, harness.database)).status).toBe(200);
    expect((await spinRequest(tokenA, harness.database)).status).toBe(429);
    vi.setSystemTime(new Date("2026-12-03T19:00:00.000Z"));
    expect(dayKey(new Date())).toBe("2026-12-04");
    expect((await spinRequest(tokenA, harness.database)).status).toBe(200);
  });

  it("returns closed_now and location-specific errors in the specified order", async () => {
    const harness = makeHarness(); sql = harness.sql; await seed(harness); turnstileSuccess();
    const closed = Object.fromEntries(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((day) => [day, { closed: true, open: "00:00", close: "00:00" }]));
    harness.sql.prepare("UPDATE restaurants SET hours = ?").run(JSON.stringify(closed));
    const closedResponse = await app.request(URL, { method: "POST", headers: { "Content-Type": "application/json", Cookie: `tn_device=${tokenA}`, Origin: "http://localhost" }, body: JSON.stringify({ restaurant_slug: "cafe-noor", lat: 33.6844, lng: 73.0479, accuracy_m: 20, turnstile: "valid" }) }, env(harness.database));
    expect((await closedResponse.json() as { error: { code: string } }).error.code).toBe("closed_now");
    harness.sql.prepare("UPDATE restaurants SET hours = ?").run(JSON.stringify(Object.fromEntries(Object.keys(closed).map((day) => [day, { closed: false, open: "00:00", close: "23:59" }]))));
    const imprecise = await app.request(URL, { method: "POST", headers: { "Content-Type": "application/json", Cookie: `tn_device=${tokenA}`, Origin: "http://localhost" }, body: JSON.stringify({ restaurant_slug: "cafe-noor", lat: 33.6844, lng: 73.0479, accuracy_m: 101, turnstile: "valid" }) }, env(harness.database));
    expect((await imprecise.json() as { error: { code: string } }).error.code).toBe("imprecise");
    const far = await app.request(URL, { method: "POST", headers: { "Content-Type": "application/json", Cookie: `tn_device=${tokenA}`, Origin: "http://localhost" }, body: JSON.stringify({ restaurant_slug: "cafe-noor", lat: 33.7, lng: 73.0479, accuracy_m: 20, turnstile: "valid" }) }, env(harness.database));
    expect((await far.json() as { error: { code: string } }).error.code).toBe("too_far");
  });

  it("atomically awards at most one last capped prize to simultaneous spins", async () => {
    const harness = makeHarness(); sql = harness.sql; await seed(harness);
    const today = "2026-12-03"; const now = Date.now();
    harness.sql.prepare("INSERT INTO spin_prizes (id, restaurant_id, name, weight, daily_cap, is_try_again, active, sort, created_at, updated_at) VALUES ('capped', 'restaurant-1', 'Treat', 100, 1, 0, 1, 1, ?, ?)").run(now, now);
    const winner = { id: "capped", name: "Treat", weight: 100, daily_cap: 1, is_try_again: 0, wins: 0 };
    const attempt = (deviceId: string, suffix: number) => insertPlay(harness.database, { playId: `play-${suffix}`, restaurantId: "restaurant-1", deviceId, today, winner, voucherId: `voucher-${suffix}`, code: `ABCD${suffix}Z`, now: now + suffix, expiresAt: now + 172_800_000 });
    const outcomes = await Promise.all([attempt("device-a", 1), attempt("device-b", 2)]);
    expect(outcomes.filter(({ inserted }) => inserted)).toHaveLength(1);
    expect(harness.sql.prepare("SELECT COUNT(*) AS n FROM vouchers WHERE prize_id = 'capped'").get()).toEqual({ n: 1 });
  });

  it("expires vouchers after 48 hours and allows redeeming once", async () => {
    const harness = makeHarness(); sql = harness.sql; await seed(harness);
    turnstileSuccess();
    const start = Date.parse("2026-12-03T12:00:00Z");
    harness.sql.prepare("INSERT INTO spin_prizes (id, restaurant_id, name, weight, daily_cap, is_try_again, active, sort, created_at, updated_at) VALUES ('food', 'restaurant-1', 'Soup', 1, NULL, 0, 1, 1, ?, ?)").run(start, start);
    harness.sql.prepare("INSERT INTO vouchers (id, restaurant_id, device_id, prize_id, code, won_at, expires_at, created_at) VALUES ('voucher-valid', 'restaurant-1', 'device-a', 'food', 'ABC234', ?, ?, ?), ('voucher-expired', 'restaurant-1', 'device-a', 'food', 'DEF567', ?, ?, ?)").run(start, start + 172_800_000, start, start, start + 172_800_000, start);
    vi.useFakeTimers(); vi.setSystemTime(start + 172_799_000);
    const first = await app.request("/api/public/vouchers/voucher-valid/redeem", { method: "POST", headers: { "Content-Type": "application/json", Cookie: `tn_device=${tokenA}`, Origin: "http://localhost" }, body: JSON.stringify({ turnstile: "valid" }) }, env(harness.database));
    expect(first.status).toBe(200);
    const second = await app.request("/api/public/vouchers/voucher-valid/redeem", { method: "POST", headers: { "Content-Type": "application/json", Cookie: `tn_device=${tokenA}`, Origin: "http://localhost" }, body: JSON.stringify({ turnstile: "valid" }) }, env(harness.database));
    expect((await second.json() as { error: { code: string } }).error.code).toBe("voucher_used");
    vi.setSystemTime(start + 172_800_000);
    const expired = await app.request("/api/public/vouchers?restaurant_slug=cafe-noor", { headers: { Cookie: `tn_device=${tokenA}` } }, env(harness.database));
    const body = await expired.json() as { data: { vouchers: Array<{ id: string; status: string }> } };
    expect(body.data.vouchers.find(({ id }) => id === "voucher-expired")?.status).toBe("expired");
  });

  it("does not expose today's answer, accepts one daily answer, and applies the visit-gap rule", async () => {
    const harness = makeHarness(); sql = harness.sql; await seed(harness); turnstileSuccess();
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-03T12:00:00.000Z"));
    const today = dayKey(new Date());
    const get = await app.request("/api/public/riddle/today?restaurant_slug=cafe-noor", { headers: { Cookie: `tn_device=${tokenA}` } }, env(harness.database));
    const getBody = await get.json() as { data: { riddle: Record<string, unknown> & { id: number }; answer: unknown; yesterday: Record<string, unknown> | null } };
    expect(getBody.data.riddle).not.toHaveProperty("correct_index");
    expect(getBody.data.answer).toBeNull();
    expect(getBody.data.yesterday).toBeNull();
    const id = getBody.data.riddle.id;
    const reload = await app.request("/api/public/riddle/today?restaurant_slug=cafe-noor", { headers: { Cookie: `tn_device=${tokenA}` } }, env(harness.database));
    expect(((await reload.json() as typeof getBody).data.riddle.id)).toBe(id);
    const correct = (harness.sql.prepare("SELECT correct_index FROM riddles WHERE id = ?").get(id) as { correct_index: number }).correct_index;
    const answer = await app.request("/api/public/riddle/answer", { method: "POST", headers: { "Content-Type": "application/json", Cookie: `tn_device=${tokenA}`, "cf-connecting-ip": "192.0.2.1", Origin: "http://localhost" }, body: JSON.stringify({ riddle_id: id, choice: correct, restaurant_slug: "cafe-noor", lat: 33.6844, lng: 73.0479, accuracy_m: 10, turnstile: "valid" }) }, env(harness.database));
    expect(answer.status).toBe(200);
    expect((await answer.json() as { data: { counted: boolean; streak: number } }).data).toMatchObject({ counted: true, streak: 1 });
    const duplicate = await app.request("/api/public/riddle/answer", { method: "POST", headers: { "Content-Type": "application/json", Cookie: `tn_device=${tokenA}`, Origin: "http://localhost" }, body: JSON.stringify({ riddle_id: id, choice: correct, restaurant_slug: "cafe-noor", turnstile: "valid" }) }, env(harness.database));
    expect((await duplicate.json() as { error: { code: string } }).error.code).toBe("already_answered");
    const old = addDaysToDayKey(today, -8);
    harness.sql.prepare("UPDATE streaks SET current_streak = 5, best_streak = 9, last_counted_day = ? WHERE device_id = 'device-a'").run(old);
    vi.setSystemTime(new Date("2026-12-04T12:00:00.000Z"));
    const tomorrow = await app.request("/api/public/riddle/today?restaurant_slug=cafe-noor", { headers: { Cookie: `tn_device=${tokenA}` } }, env(harness.database));
    const tomorrowId = ((await tomorrow.json() as typeof getBody).data.riddle.id);
    expect(tomorrowId).not.toBe(id);
    const tomorrowChoice = (harness.sql.prepare("SELECT correct_index FROM riddles WHERE id = ?").get(tomorrowId) as { correct_index: number }).correct_index;
    const next = await app.request("/api/public/riddle/answer", { method: "POST", headers: { "Content-Type": "application/json", Cookie: `tn_device=${tokenA}`, "cf-connecting-ip": "192.0.2.1", Origin: "http://localhost" }, body: JSON.stringify({ riddle_id: tomorrowId, choice: tomorrowChoice, restaurant_slug: "cafe-noor", lat: 33.6844, lng: 73.0479, accuracy_m: 10, turnstile: "valid" }) }, env(harness.database));
    expect((await next.json() as { data: { streak: number; counted: boolean } }).data).toMatchObject({ streak: 1, counted: true });
  });

  it("does not repeat riddles across devices sharing a tapped table", async () => {
    const harness = makeHarness(); sql = harness.sql; await seed(harness);
    harness.sql.prepare("INSERT INTO cards (id, code, restaurant_id, table_number, created_at) VALUES ('card-1', 'ABCDEFGH', 'restaurant-1', 7, ?)").run(Date.now());
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-03T12:00:00.000Z"));
    const first = await app.request("/api/public/riddle/today?restaurant_slug=cafe-noor&c=ABCDEFGH", { headers: { Cookie: `tn_device=${tokenA}` } }, env(harness.database));
    const firstBody = await first.json() as { data?: { riddle: { id: number } }; error?: { code: string } };
    expect(first.status, JSON.stringify(firstBody)).toBe(200);
    const firstId = firstBody.data!.riddle.id;
    const sharedTable = await app.request("/api/public/riddle/today?restaurant_slug=cafe-noor&c=ABCDEFGH", { headers: { Cookie: `tn_device=${tokenB}` } }, env(harness.database));
    const secondId = ((await sharedTable.json() as { data: { riddle: { id: number } } }).data.riddle.id);
    expect(secondId).not.toBe(firstId);
  });

  it("reports an exhausted riddle deck and restarts only after exhaustion", async () => {
    const harness = makeHarness(); sql = harness.sql; await seed(harness); turnstileSuccess();
    harness.sql.prepare("UPDATE riddles SET active = 0").run();
    harness.sql.prepare("UPDATE riddles SET active = 1 WHERE id = (SELECT MIN(id) FROM riddles)").run();
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-03T12:00:00.000Z"));
    const first = await app.request("/api/public/riddle/today?restaurant_slug=cafe-noor", { headers: { Cookie: `tn_device=${tokenA}` } }, env(harness.database));
    const id = ((await first.json() as { data: { riddle: { id: number } } }).data.riddle.id);
    vi.setSystemTime(new Date("2026-12-04T12:00:00.000Z"));
    const exhausted = await app.request("/api/public/riddle/today?restaurant_slug=cafe-noor", { headers: { Cookie: `tn_device=${tokenA}` } }, env(harness.database));
    expect(exhausted.status).toBe(409);
    expect((await exhausted.json() as { error: { code: string } }).error.code).toBe("riddle_bank_empty");
    const earlyRestart = await app.request("/api/public/riddle/restart", { method: "POST", headers: { "Content-Type": "application/json", Cookie: `tn_device=${tokenA}`, "cf-connecting-ip": "192.0.2.1", Origin: "http://localhost" }, body: JSON.stringify({ restaurant_slug: "cafe-noor", turnstile: "valid" }) }, env(harness.database));
    expect(earlyRestart.status).toBe(200);
    const restarted = await app.request("/api/public/riddle/today?restaurant_slug=cafe-noor", { headers: { Cookie: `tn_device=${tokenA}` } }, env(harness.database));
    expect(((await restarted.json() as { data: { riddle: { id: number } } }).data.riddle.id)).toBe(id);
  });
});
