import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hashDeviceToken } from "../../src/server/public/device";
import { cleanupTriviaRooms } from "../../src/server/public/trivia";
import { app } from "../../src/server";
import { TRIVIA_MAX_PLAYERS, TRIVIA_QUESTIONS_PER_GAME, TRIVIA_ROOM_TTL_MS, TRIVIA_QUESTION_SECONDS, TRIVIA_REVEAL_SECONDS } from "../../src/shared/constants";

const SECRET = "fake-trivia-turnstile";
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
        async first<T>(column?: string): Promise<T | null> { const row = sql.prepare(query).get(...values as (null | number | string | Uint8Array)[]) as Record<string, unknown> | undefined; if (!row) return null; return (column === undefined ? row : row[column]) as T ?? null; },
        async all<T>() { return { results: sql.prepare(query).all(...values as (null | number | string | Uint8Array)[]) as T[], success: true, meta: {} }; },
        async run() { const result = sql.prepare(query).run(...values as (null | number | string | Uint8Array)[]); return { success: true, meta: { changes: Number(result.changes) } }; },
        async raw<T>() { const statement = sql.prepare(query); statement.setReturnArrays(true); return statement.all(...values as (null | number | string | Uint8Array)[]) as T[]; },
      };
    },
    batch(statements: Array<{ run(): Promise<{ meta: { changes: number } }> }>) {
      const result = batchQueue.then(async () => { sql.exec("BEGIN"); try { const values = []; for (const statement of statements) values.push(await statement.run()); sql.exec("COMMIT"); return values; } catch (exception) { sql.exec("ROLLBACK"); throw exception; } });
      batchQueue = result.then(() => undefined, () => undefined);
      return result;
    },
  } as unknown as D1Database;
  return { sql, database };
}

const env = (DB: D1Database) => ({ DB, BASE_URL: "http://localhost", TURNSTILE_SECRET_KEY: SECRET, TURNSTILE_SITE_KEY: "site-key", ENVIRONMENT: "test" }) as unknown as Env;
function turnstileSuccess() { vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200, headers: { "Content-Type": "application/json" } }))); }
function tokenFor(index: number) { return `DeviceToken${String(index).padStart(11, "0")}`; }
function writeHeaders(token: string) { return { "Content-Type": "application/json", Cookie: `tn_device=${token}`, "cf-connecting-ip": "192.0.2.1", Origin: "http://localhost" }; }
async function seed(harness: ReturnType<typeof makeHarness>, deviceCount: number) {
  const now = Date.now();
  harness.sql.prepare(`INSERT INTO accounts (id, business_name, owner_name, owner_phone, plan, status, trial_ends_at, started_at, paid_until, grace_days, pack_basic, pack_premium, pack_advanced, created_at)
    VALUES ('account-1', 'Cafe Noor', 'Amina', '+923001234567', 'monthly', 'active', '2099-01-01', ?, '2099-01-01', 7, 0, 0, 1, ?)`).run(now, now);
  harness.sql.prepare("INSERT INTO restaurants (id, account_id, name, slug, created_at) VALUES ('restaurant-1', 'account-1', 'Cafe Noor', 'cafe-noor', ?)").run(now);
  for (let index = 0; index < deviceCount; index += 1) {
    const token = tokenFor(index); const tokenHash = await hashDeviceToken(token);
    harness.sql.prepare("INSERT INTO devices (id, token_hash, first_seen, last_seen) VALUES (?, ?, ?, ?)").run(`device-${index}`, tokenHash, now, now);
  }
}

describe("Phase 6 Table Trivia endpoints", () => {
  let sql: DatabaseSync | undefined;
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); sql?.close(); sql = undefined; });

  it("runs a timestamp-scored game with four players and hides answers until reveal", async () => {
    const harness = makeHarness(); sql = harness.sql; await seed(harness, 5); turnstileSuccess();
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-04T12:00:00.000Z"));
    const joins = await Promise.all(Array.from({ length: 4 }, (_, index) => app.request("/api/public/trivia/join", { method: "POST", headers: writeHeaders(tokenFor(index)), body: JSON.stringify({ slug: "cafe-noor", table: 5, nickname: "Spicy Falcon", turnstile: "valid" }) }, env(harness.database))));
    const joinBodies = await Promise.all(joins.map(async (response) => { expect(response.status).toBe(200); return await response.json() as { data: { roomId: string; playerId: string; nickname: string } }; }));
    expect(new Set(joinBodies.map(({ data }) => data.roomId)).size).toBe(1);
    expect(new Set(joinBodies.map(({ data }) => data.nickname)).size).toBe(4);
    const roomId = joinBodies[0]!.data.roomId;
    const rejoin = await app.request("/api/public/trivia/join", { method: "POST", headers: writeHeaders(tokenFor(0)), body: JSON.stringify({ slug: "cafe-noor", table: 5, nickname: "Spicy Falcon", turnstile: "valid" }) }, env(harness.database));
    expect((await rejoin.json() as { data: { playerId: string } }).data.playerId).toBe(joinBodies[0]!.data.playerId);
    const started = await app.request(`/api/public/trivia/${roomId}/start`, { method: "POST", headers: writeHeaders(tokenFor(0)), body: JSON.stringify({ turnstile: "valid" }) }, env(harness.database));
    const startData = (await started.json() as { data: { startedAt: number } }).data;
    expect(started.status).toBe(200);
    const countdown = await app.request(`/api/public/trivia/${roomId}/state?playerId=${joinBodies[0]!.data.playerId}`, { headers: writeHeaders(tokenFor(0)) }, env(harness.database));
    expect((await countdown.json() as { data: { status: string } }).data.status).toBe("countdown");

    const cycleMs = (TRIVIA_QUESTION_SECONDS + TRIVIA_REVEAL_SECONDS) * 1000;
    const totalScores = [0, 0, 0, 0];
    for (let qIndex = 0; qIndex < TRIVIA_QUESTIONS_PER_GAME; qIndex += 1) {
      vi.setSystemTime(startData.startedAt + qIndex * cycleMs);
      const stateResponse = await app.request(`/api/public/trivia/${roomId}/state?playerId=${joinBodies[0]!.data.playerId}&lang=en`, { headers: writeHeaders(tokenFor(0)) }, env(harness.database));
      const state = (await stateResponse.json() as { data: { status: string; qIndex: number; question: { id: number; correct_index?: number } | null } }).data;
      expect(state.status).toBe("question"); expect(state.qIndex).toBe(qIndex); expect(state.question).not.toHaveProperty("correct_index");
      const answerIndex = (harness.sql.prepare("SELECT correct_index FROM trivia_questions WHERE id = ?").get(state.question!.id) as { correct_index: number }).correct_index;
      for (let playerIndex = 0; playerIndex < 4; playerIndex += 1) {
        const response = await app.request(`/api/public/trivia/${roomId}/answer`, { method: "POST", headers: writeHeaders(tokenFor(playerIndex)), body: JSON.stringify({ playerId: joinBodies[playerIndex]!.data.playerId, qIndex, choice: answerIndex, turnstile: "valid" }) }, env(harness.database));
        const answer = await response.json() as { data: { score: number; correct: boolean } };
        expect(answer.data).toMatchObject({ score: 150, correct: true, accepted: true, answeredMs: 0 }); totalScores[playerIndex] = totalScores[playerIndex]! + answer.data.score;
        if (playerIndex === 0) {
          const duplicate = await app.request(`/api/public/trivia/${roomId}/answer`, { method: "POST", headers: writeHeaders(tokenFor(0)), body: JSON.stringify({ playerId: joinBodies[0]!.data.playerId, qIndex, choice: answerIndex, turnstile: "valid" }) }, env(harness.database));
          expect((await duplicate.json() as { error: { code: string } }).error.code).toBe("already_answered");
        }
      }
      vi.setSystemTime(startData.startedAt + qIndex * cycleMs + TRIVIA_QUESTION_SECONDS * 1000);
      const reveal = await app.request(`/api/public/trivia/${roomId}/state?playerId=${joinBodies[0]!.data.playerId}`, { headers: writeHeaders(tokenFor(0)) }, env(harness.database));
      expect((await reveal.json() as { data: { status: string; question: { correct_index?: number } } }).data).toMatchObject({ status: "reveal", question: { correct_index: answerIndex } });
    }
    vi.setSystemTime(startData.startedAt + TRIVIA_QUESTIONS_PER_GAME * cycleMs);
    const finished = await app.request(`/api/public/trivia/${roomId}/state?playerId=${joinBodies[0]!.data.playerId}`, { headers: writeHeaders(tokenFor(0)) }, env(harness.database));
    const finishedBody = (await finished.json() as { data: { status: string; players: Array<{ id: string; score: number; rank: number }>; restaurantLeaderboard: { today: Array<{ id: string; score: number; date: string }>; allTime: Array<{ id: string; score: number; date: string }> } } }).data;
    expect(finishedBody.status).toBe("finished");
    expect(finishedBody.players.map(({ score }) => score)).toEqual(totalScores);
    expect(finishedBody.players.map(({ rank }) => rank)).toEqual([1, 1, 1, 1]);
    expect(finishedBody.restaurantLeaderboard.today).toHaveLength(4);
    expect(finishedBody.restaurantLeaderboard.allTime.map(({ id }) => id)).toContain(joinBodies[0]!.data.playerId);
    expect(finishedBody.restaurantLeaderboard.today.every(({ date }) => date === "2026-12-04")).toBe(true);
    expect((harness.sql.prepare("SELECT status FROM trivia_rooms WHERE id = ?").get(roomId) as { status: string }).status).toBe("finished");
    const replay = await app.request("/api/public/trivia/join", { method: "POST", headers: writeHeaders(tokenFor(4)), body: JSON.stringify({ slug: "cafe-noor", table: 5, nickname: "Spicy Falcon", turnstile: "valid" }) }, env(harness.database));
    expect(replay.status).toBe(200);
    const replayData = (await replay.json() as { data: { roomId: string; phase: string } }).data;
    expect(replayData.phase).toBe("lobby"); expect(replayData.roomId).not.toBe(roomId);
  }, 15_000);

  it("enforces the eight-player room cap and expires rooms at the configured lifetime", async () => {
    const harness = makeHarness(); sql = harness.sql; await seed(harness, TRIVIA_MAX_PLAYERS + 1); turnstileSuccess();
    vi.useFakeTimers(); const now = Date.parse("2026-12-04T12:00:00.000Z"); vi.setSystemTime(now);
    const joins = await Promise.all(Array.from({ length: TRIVIA_MAX_PLAYERS }, (_, index) => app.request("/api/public/trivia/join", { method: "POST", headers: writeHeaders(tokenFor(index)), body: JSON.stringify({ slug: "cafe-noor", table: 7, nickname: "Spicy Falcon", turnstile: "valid" }) }, env(harness.database))));
    expect(joins.every(({ status }) => status === 200)).toBe(true);
    const roomId = ((await joins[0]!.json()) as { data: { roomId: string } }).data.roomId;
    const full = await app.request("/api/public/trivia/join", { method: "POST", headers: writeHeaders(tokenFor(TRIVIA_MAX_PLAYERS)), body: JSON.stringify({ slug: "cafe-noor", table: 7, nickname: "Spicy Falcon", turnstile: "valid" }) }, env(harness.database));
    expect((await full.json() as { error: { code: string } }).error.code).toBe("room_full");
    expect(Number((harness.sql.prepare("SELECT expires_at - created_at AS age FROM trivia_rooms WHERE id = ?").get(roomId) as { age: number }).age)).toBe(TRIVIA_ROOM_TTL_MS);
    vi.setSystemTime(now + TRIVIA_ROOM_TTL_MS + 1);
    const fresh = await app.request("/api/public/trivia/join", { method: "POST", headers: writeHeaders(tokenFor(TRIVIA_MAX_PLAYERS)), body: JSON.stringify({ slug: "cafe-noor", table: 7, nickname: "Spicy Falcon", turnstile: "valid" }) }, env(harness.database));
    expect(fresh.status).toBe(200);
    const oldState = await app.request(`/api/public/trivia/${roomId}/state?playerId=missing`, { headers: writeHeaders(tokenFor(0)) }, env(harness.database));
    expect((await oldState.json() as { error: { code: string } }).error.code).toBe("room_not_found");
    await cleanupTriviaRooms(harness.database, now + 24 * 60 * 60 * 1000 + 1);
    expect((harness.sql.prepare("SELECT COUNT(*) AS count FROM trivia_rooms WHERE id = ?").get(roomId) as { count: number }).count).toBe(0);
  });

  it("reports available round lengths and applies selected settings to a shared lobby", async () => {
    const harness = makeHarness(); sql = harness.sql; await seed(harness, 3); turnstileSuccess();
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-04T12:00:00.000Z"));
    const join = async (token: string, settings: { questionCount: number; category: string | null; difficulty: string | null }) => app.request("/api/public/trivia/join", {
      method: "POST", headers: writeHeaders(token), body: JSON.stringify({ slug: "cafe-noor", table: 9, nickname: "Spicy Falcon", ...settings, turnstile: "valid" }),
    }, env(harness.database));
    const first = await join(tokenFor(0), { questionCount: 10, category: "food", difficulty: "easy" });
    const firstData = (await first.json() as { data: { roomId: string } }).data;
    const second = await join(tokenFor(1), { questionCount: 40, category: "food", difficulty: null });
    const secondData = (await second.json() as { data: { roomId: string; questionCount: number } }).data;
    expect(secondData).toMatchObject({ roomId: firstData.roomId, questionCount: 40 });

    const availability = await app.request("/api/public/trivia/question-counts?category=movies%20and%20music", {}, env(harness.database));
    expect(availability.status).toBe(200);
    expect(await availability.json()).toMatchObject({ data: { available: 20, questionCounts: [10, 20] } });
    const tooNarrow = await app.request("/api/public/trivia/question-counts?category=movies%20and%20music&difficulty=hard", {}, env(harness.database));
    expect(await tooNarrow.json()).toMatchObject({ data: { available: 4, questionCounts: [] } });

    const started = await app.request(`/api/public/trivia/${firstData.roomId}/start`, { method: "POST", headers: writeHeaders(tokenFor(0)), body: JSON.stringify({ turnstile: "valid" }) }, env(harness.database));
    expect(started.status).toBe(200);
    const stored = harness.sql.prepare("SELECT question_count, category_filter, difficulty_filter, question_ids FROM trivia_rooms WHERE id = ?").get(firstData.roomId) as { question_count: number; category_filter: string; difficulty_filter: string | null; question_ids: string };
    expect(stored).toMatchObject({ question_count: 40, category_filter: "food", difficulty_filter: null });
    expect(JSON.parse(stored.question_ids) as number[]).toHaveLength(40);
  });

  it("scores solo answers on the server and keeps the answer key out of the question response", async () => {
    const harness = makeHarness(); sql = harness.sql; await seed(harness, 1); turnstileSuccess();
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-04T12:00:00.000Z"));
    const start = await app.request("/api/public/trivia/solo", { method: "POST", headers: writeHeaders(tokenFor(0)), body: JSON.stringify({ questionCount: 20, category: "food", difficulty: null, turnstile: "valid" }) }, env(harness.database));
    const run = (await start.json() as { data: { runId: string; questions: Array<{ id: number; category: string; correct_index?: number }> } }).data;
    expect(run.questions).toHaveLength(20);
    expect(run.questions.every((question) => !("correct_index" in question))).toBe(true);
    expect(run.questions.every((question) => question.category === "food")).toBe(true);
    const choices = run.questions.map(({ id }) => (harness.sql.prepare("SELECT correct_index FROM trivia_questions WHERE id = ?").get(id) as { correct_index: number }).correct_index);
    const scored = await app.request("/api/public/trivia/solo/score", { method: "POST", headers: writeHeaders(tokenFor(0)), body: JSON.stringify({ runId: run.runId, choices, turnstile: "valid" }) }, env(harness.database));
    expect(await scored.json()).toMatchObject({ data: { score: 2000, correctCount: 20 } });
  });

  it("accepts a filtered custom display name and rejects profanity", async () => {
    const harness = makeHarness(); sql = harness.sql; await seed(harness, 1); turnstileSuccess();
    const accepted = await app.request("/api/public/trivia/join", { method: "POST", headers: writeHeaders(tokenFor(0)), body: JSON.stringify({ slug: "cafe-noor", table: 5, nickname: "Amina Noor", turnstile: "valid" }) }, env(harness.database));
    expect(accepted.status).toBe(200);
    expect((await accepted.json() as { data: { nickname: string } }).data.nickname).toBe("Amina Noor");
    const rejected = await app.request("/api/public/trivia/join", { method: "POST", headers: writeHeaders(tokenFor(0)), body: JSON.stringify({ slug: "cafe-noor", table: 5, nickname: "fuck", turnstile: "valid" }) }, env(harness.database));
    expect(rejected.status).toBe(400);
  });
});
