import { Hono } from "hono";
import { z } from "zod";
import { dayKey } from "../../shared/time";
import { computeStatus } from "../admin/accounts/status";
import { findDevice } from "./device";
import { verifyTurnstile } from "./turnstile";
import { createUlid } from "../../shared/ids";
import { TRIVIA_MAX_PLAYERS, TRIVIA_NICKNAMES, TRIVIA_POLL_MS, TRIVIA_QUESTIONS_PER_GAME, TRIVIA_QUESTION_SECONDS, TRIVIA_REVEAL_SECONDS, TRIVIA_ROOM_RETENTION_MS, TRIVIA_ROOM_TTL_MS, TRIVIA_START_DELAY_MS } from "../../shared/constants";
import { chooseTriviaQuestionSet, deriveTriviaState, rankTriviaPlayers, triviaAnswerScore, type TriviaQuestionBankItem } from "../../shared/trivia";

type TriviaEnvironment = { Bindings: Env };
export const publicTriviaRoutes = new Hono<TriviaEnvironment>();
const JoinBodySchema = z.strictObject({ slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u), table: z.number().int().min(1).max(9999), nickname: z.enum(TRIVIA_NICKNAMES), turnstile: z.string().min(1).max(2048) });
const StartBodySchema = z.strictObject({ turnstile: z.string().min(1).max(2048) });
const AnswerBodySchema = z.strictObject({ playerId: z.string().min(1).max(80), qIndex: z.number().int().min(0).max(9), choice: z.number().int().min(0).max(3), turnstile: z.string().min(1).max(2048) });
const SoloStartBodySchema = z.strictObject({ turnstile: z.string().min(1).max(2048) });
const SoloScoreBodySchema = z.strictObject({ runId: z.string().min(1).max(80), choices: z.array(z.number().int().min(0).max(3)).length(TRIVIA_QUESTIONS_PER_GAME), turnstile: z.string().min(1).max(2048) });
const QuestionResponseSchema = z.strictObject({ id: z.number().int(), category: z.string(), difficulty: z.enum(["easy", "medium", "hard"]), question_en: z.string(), question_ru: z.string(), options_en: z.array(z.string()).length(4), options_ru: z.array(z.string()).length(4), correct_index: z.number().int().min(0).max(3).optional() });
const JoinResponseSchema = z.strictObject({ data: z.strictObject({ roomId: z.string(), playerId: z.string(), nickname: z.enum(TRIVIA_NICKNAMES), players: z.array(z.object({ id: z.string(), nickname: z.enum(TRIVIA_NICKNAMES) })), phase: z.enum(["lobby", "countdown", "question", "reveal", "finished"]), pollMs: z.literal(TRIVIA_POLL_MS) }) });

publicTriviaRoutes.post("/trivia/join", async (context) => {
  const parsed = JoinBodySchema.safeParse(await json(context.req.raw));
  if (!parsed.success) return error("invalid_request", 400);
  if (!await verifyTurnstile(parsed.data.turnstile, context.req.header("cf-connecting-ip") ?? null, context.env.TURNSTILE_SECRET_KEY ?? "")) return error("turnstile_failed", 403);
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return error("unauthorized", 401);
  const db = context.env.DB;
  const restaurant = await loadTriviaRestaurant(db, parsed.data.slug);
  if (restaurant === null) return error("page_not_live", 403);
  const live = computeStatus({ plan: restaurant.plan, status: restaurant.status, trialEndsAt: restaurant.trial_ends_at, paidUntil: restaurant.paid_until, graceDays: restaurant.grace_days, leaveReason: restaurant.leave_reason }, dayKey(new Date()), restaurant.has_onetime_payment > 0);
  if (!live.pageLive) return error("page_not_live", 403);
  if (!live.serverFeaturesEnabled) return error("server_features_disabled", 403);
  if (restaurant.pack_advanced !== 1) return error("pack_required", 403);

  const now = Date.now();
  await db.prepare("UPDATE trivia_rooms SET status = 'finished', updated_at = ? WHERE restaurant_id = ? AND table_number = ? AND status IN ('lobby', 'playing') AND expires_at <= ?")
    .bind(now, restaurant.id, parsed.data.table, now).run();
  const gameLengthMs = TRIVIA_QUESTIONS_PER_GAME * (TRIVIA_QUESTION_SECONDS + TRIVIA_REVEAL_SECONDS) * 1000;
  await db.prepare("UPDATE trivia_rooms SET status = 'finished', updated_at = ? WHERE restaurant_id = ? AND table_number = ? AND status = 'playing' AND started_at + ? <= ?")
    .bind(now, restaurant.id, parsed.data.table, gameLengthMs, now).run();
  let room = await db.prepare("SELECT id, restaurant_id, table_number, status, question_ids, started_at, expires_at, created_at FROM trivia_rooms WHERE restaurant_id = ? AND table_number = ? AND status IN ('lobby', 'playing') AND expires_at > ?")
    .bind(restaurant.id, parsed.data.table, now).first<RoomRow>();
  if (room === null) {
    const id = createUlid(now);
    try {
      await db.prepare("INSERT INTO trivia_rooms (id, restaurant_id, table_number, status, question_ids, started_at, expires_at, created_at, updated_at) VALUES (?, ?, ?, 'lobby', '[]', NULL, ?, ?, ?)")
        .bind(id, restaurant.id, parsed.data.table, now + TRIVIA_ROOM_TTL_MS, now, now).run();
    } catch {
      // A concurrent join may have created this table's lobby between the lookup and insert.
    }
    room = await db.prepare("SELECT id, restaurant_id, table_number, status, question_ids, started_at, expires_at, created_at FROM trivia_rooms WHERE restaurant_id = ? AND table_number = ? AND status IN ('lobby', 'playing') AND expires_at > ?")
      .bind(restaurant.id, parsed.data.table, now).first<RoomRow>();
  }
  if (room === null) return error("room_not_found", 404);
  const priorPlayer = await db.prepare("SELECT id, nickname FROM trivia_players WHERE room_id = ? AND device_id = ?").bind(room.id, device.id).first<{ id: string; nickname: string }>();
  let player = priorPlayer;
  if (player === null) {
    const names = rotateNicknameChoices(parsed.data.nickname);
    const count = await db.prepare("SELECT COUNT(*) AS count FROM trivia_players WHERE room_id = ?").bind(room.id).first<{ count: number }>();
    if ((count?.count ?? 0) >= TRIVIA_MAX_PLAYERS) return error("room_full", 409);
    for (const nickname of names) {
      const candidateId = createUlid(now);
      try {
        const inserted = await db.prepare("INSERT INTO trivia_players (id, room_id, device_id, nickname, score, created_at) SELECT ?, ?, ?, ?, 0, ? WHERE (SELECT COUNT(*) FROM trivia_players WHERE room_id = ?) < ?")
          .bind(candidateId, room.id, device.id, nickname, now, room.id, TRIVIA_MAX_PLAYERS).run();
        if (inserted.meta.changes === 1) { player = { id: candidateId, nickname }; break; }
      } catch { /* Another device may have claimed this fixed nickname first. */ }
    }
    if (player === null) return error("room_full", 409);
  }
  const players = await loadPlayers(db, room.id);
  const phase = deriveTriviaState(room.started_at, now).phase;
  return context.json(JoinResponseSchema.parse({ data: { roomId: room.id, playerId: player.id, nickname: player.nickname, players, phase, pollMs: TRIVIA_POLL_MS } }));
});

publicTriviaRoutes.post("/trivia/:roomId/start", async (context) => {
  const params = z.strictObject({ roomId: z.string().min(1).max(80) }).safeParse(context.req.param());
  const body = StartBodySchema.safeParse(await json(context.req.raw));
  if (!params.success || !body.success) return error("invalid_request", 400);
  if (!await verifyTurnstile(body.data.turnstile, context.req.header("cf-connecting-ip") ?? null, context.env.TURNSTILE_SECRET_KEY ?? "")) return error("turnstile_failed", 403);
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return error("unauthorized", 401);
  const room = await context.env.DB.prepare(`SELECT r.id, r.restaurant_id, r.status, r.expires_at, r.created_at, a.pack_advanced, a.plan, a.status AS account_status, a.trial_ends_at, a.paid_until, a.grace_days, a.leave_reason,
    (SELECT COUNT(*) FROM payments p WHERE p.account_id = a.id AND p.kind = 'onetime' AND p.voided_at IS NULL) AS has_onetime_payment
    FROM trivia_rooms r JOIN restaurants x ON x.id = r.restaurant_id JOIN accounts a ON a.id = x.account_id WHERE r.id = ?`)
    .bind(params.data.roomId).first<RoomStartRow>();
  if (room === null || room.expires_at <= Date.now()) return error("room_not_found", 404);
  const status = computeStatus({ plan: room.plan, status: room.account_status, trialEndsAt: room.trial_ends_at, paidUntil: room.paid_until, graceDays: room.grace_days, leaveReason: room.leave_reason }, dayKey(new Date()), room.has_onetime_payment > 0);
  if (!status.pageLive) return error("page_not_live", 403);
  if (!status.serverFeaturesEnabled) return error("server_features_disabled", 403);
  if (room.pack_advanced !== 1) return error("pack_required", 403);
  if (room.status !== "lobby") return error("invalid_state", 409);
  const player = await context.env.DB.prepare("SELECT id FROM trivia_players WHERE room_id = ? AND device_id = ?").bind(room.id, device.id).first<{ id: string }>();
  if (player === null) return error("unauthorized", 403);
  const questions = await context.env.DB.prepare("SELECT id, difficulty FROM trivia_questions").all<TriviaQuestionBankItem>();
  let selected: number[];
  try { selected = chooseTriviaQuestionSet(questions.results ?? []).map(({ id }) => id); }
  catch { return error("invalid_state", 500); }
  const now = Date.now(); const startedAt = now + TRIVIA_START_DELAY_MS;
  const update = await context.env.DB.prepare("UPDATE trivia_rooms SET status = 'playing', question_ids = ?, started_at = ?, updated_at = ? WHERE id = ? AND status = 'lobby' AND expires_at > ?")
    .bind(JSON.stringify(selected), startedAt, now, room.id, now).run();
  if (update.meta.changes !== 1) return error("invalid_state", 409);
  return context.json({ data: { startedAt, pollMs: TRIVIA_POLL_MS } });
});

publicTriviaRoutes.get("/trivia/:roomId/state", async (context) => {
  const query = z.strictObject({ playerId: z.string().min(1).max(80), lang: z.enum(["en", "ru"]).default("en") }).safeParse(context.req.query());
  if (!query.success) return error("invalid_request", 400);
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return error("unauthorized", 401);
  const room = await context.env.DB.prepare("SELECT id, restaurant_id, table_number, status, question_ids, started_at, expires_at, created_at FROM trivia_rooms WHERE id = ?")
    .bind(context.req.param("roomId")).first<RoomRow>();
  if (room === null || room.expires_at <= Date.now()) return error("room_not_found", 404);
  const player = await context.env.DB.prepare("SELECT id FROM trivia_players WHERE id = ? AND room_id = ? AND device_id = ?")
    .bind(query.data.playerId, room.id, device.id).first<{ id: string }>();
  if (player === null) return error("unauthorized", 403);
  const derived = deriveTriviaState(room.started_at, Date.now());
  const questionIds = parseQuestionIds(room.question_ids, room.status);
  const currentId = derived.phase === "question" || derived.phase === "reveal" ? questionIds[derived.qIndex] : undefined;
  let question: PublicTriviaQuestion | null = null;
  if (currentId !== undefined) {
    const found = await context.env.DB.prepare("SELECT id, category, difficulty, question_en, question_ru, options_en, options_ru, correct_index FROM trivia_questions WHERE id = ?").bind(currentId).first<TriviaQuestionRow>();
    if (found !== null) question = publicQuestion(found, derived.phase === "reveal" ? found.correct_index : undefined);
  }
  const [players, answerCount] = await Promise.all([
    loadRankings(context.env.DB, room.id),
    derived.phase === "question" ? context.env.DB.prepare("SELECT COUNT(*) AS count FROM trivia_answers WHERE room_id = ? AND q_index = ?").bind(room.id, derived.qIndex).first<{ count: number }>() : Promise.resolve({ count: 0 }),
  ]);
  const answered = await context.env.DB.prepare("SELECT 1 AS yes FROM trivia_answers WHERE player_id = ? AND q_index = ?").bind(player.id, derived.qIndex).first<{ yes: number }>();
  return context.json({ data: { roomId: room.id, table: room.table_number, status: derived.phase, qIndex: derived.qIndex, question, phaseElapsedMs: derived.phaseElapsedMs, countdownMs: derived.countdownMs, answerCount: answerCount?.count ?? 0, answered: answered !== null, players, pollMs: TRIVIA_POLL_MS } });
});

publicTriviaRoutes.post("/trivia/:roomId/answer", async (context) => {
  const params = z.strictObject({ roomId: z.string().min(1).max(80) }).safeParse(context.req.param());
  const body = AnswerBodySchema.safeParse(await json(context.req.raw));
  if (!params.success || !body.success) return error("invalid_request", 400);
  if (!await verifyTurnstile(body.data.turnstile, context.req.header("cf-connecting-ip") ?? null, context.env.TURNSTILE_SECRET_KEY ?? "")) return error("turnstile_failed", 403);
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return error("unauthorized", 401);
  const now = Date.now();
  const room = await context.env.DB.prepare("SELECT id, question_ids, status, started_at, expires_at FROM trivia_rooms WHERE id = ?").bind(params.data.roomId).first<Pick<RoomRow, "id" | "question_ids" | "status" | "started_at" | "expires_at">>();
  if (room === null || room.expires_at <= now) return error("room_not_found", 404);
  const player = await context.env.DB.prepare("SELECT id FROM trivia_players WHERE id = ? AND room_id = ? AND device_id = ?").bind(body.data.playerId, room.id, device.id).first<{ id: string }>();
  if (player === null) return error("unauthorized", 403);
  const derived = deriveTriviaState(room.started_at, now);
  if (room.status !== "playing" || derived.phase !== "question" || derived.qIndex !== body.data.qIndex) return error("invalid_state", 409);
  const questionId = parseQuestionIds(room.question_ids, room.status)[derived.qIndex];
  if (questionId === undefined) return error("invalid_state", 409);
  const question = await context.env.DB.prepare("SELECT correct_index FROM trivia_questions WHERE id = ?").bind(questionId).first<{ correct_index: number }>();
  if (question === null) return error("invalid_state", 500);
  const correct = body.data.choice === question.correct_index;
  const answerMs = derived.phaseElapsedMs;
  const score = triviaAnswerScore(correct, answerMs);
  try {
    await context.env.DB.batch([
      context.env.DB.prepare("INSERT INTO trivia_answers (room_id, player_id, q_index, choice, answered_ms, correct, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(room.id, player.id, derived.qIndex, body.data.choice, answerMs, Number(correct), now),
      context.env.DB.prepare("UPDATE trivia_players SET score = score + ? WHERE id = ? AND EXISTS (SELECT 1 FROM trivia_answers WHERE player_id = ? AND q_index = ? AND correct = 1)")
        .bind(score, player.id, player.id, derived.qIndex),
    ]);
  } catch {
    const prior = await context.env.DB.prepare("SELECT 1 AS yes FROM trivia_answers WHERE player_id = ? AND q_index = ?").bind(player.id, derived.qIndex).first<{ yes: number }>();
    return error(prior === null ? "invalid_state" : "already_answered", 409);
  }
  return context.json({ data: { accepted: true, correct, score, answeredMs: answerMs } });
});

publicTriviaRoutes.post("/trivia/solo", async (context) => {
  const body = SoloStartBodySchema.safeParse(await json(context.req.raw));
  if (!body.success) return error("invalid_request", 400);
  if (!await verifyTurnstile(body.data.turnstile, context.req.header("cf-connecting-ip") ?? null, context.env.TURNSTILE_SECRET_KEY ?? "")) return error("turnstile_failed", 403);
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return error("unauthorized", 401);
  const questions = await context.env.DB.prepare("SELECT id, difficulty FROM trivia_questions").all<TriviaQuestionBankItem>();
  let selected: TriviaQuestionBankItem[];
  try { selected = chooseTriviaQuestionSet(questions.results ?? []); }
  catch { return error("invalid_state", 500); }
  const now = Date.now(); const runId = createUlid(now); const questionIds = selected.map(({ id }) => id);
  await context.env.DB.prepare("INSERT INTO trivia_solo_runs (id, device_id, question_ids, score, submitted_at, expires_at, created_at) VALUES (?, ?, ?, 0, NULL, ?, ?)")
    .bind(runId, device.id, JSON.stringify(questionIds), now + TRIVIA_ROOM_TTL_MS, now).run();
  const rows = await loadQuestions(context.env.DB, questionIds);
  return context.json({ data: { runId, questions: rows.map((row) => publicQuestion(row, undefined)) } });
});

publicTriviaRoutes.post("/trivia/solo/score", async (context) => {
  const body = SoloScoreBodySchema.safeParse(await json(context.req.raw));
  if (!body.success) return error("invalid_request", 400);
  if (!await verifyTurnstile(body.data.turnstile, context.req.header("cf-connecting-ip") ?? null, context.env.TURNSTILE_SECRET_KEY ?? "")) return error("turnstile_failed", 403);
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return error("unauthorized", 401);
  const now = Date.now();
  const run = await context.env.DB.prepare("SELECT id, question_ids, score, submitted_at, expires_at FROM trivia_solo_runs WHERE id = ? AND device_id = ?").bind(body.data.runId, device.id).first<SoloRunRow>();
  if (run === null) return error("not_found", 404);
  if (run.expires_at <= now) return error("room_not_found", 404);
  if (run.submitted_at !== null) return error("invalid_state", 409);
  const ids = parseQuestionIds(run.question_ids, "playing");
  const questions = await loadQuestions(context.env.DB, ids);
  if (questions.length !== TRIVIA_QUESTIONS_PER_GAME) return error("invalid_state", 500);
  const answers = body.data.choices.map((choice, index) => ({ index, choice, correct: choice === questions[index]!.correct_index }));
  const score = answers.filter(({ correct }) => correct).length * 100;
  const statements = [
    ...answers.map(({ index, choice, correct }) => context.env.DB.prepare("INSERT INTO trivia_solo_answers (run_id, q_index, choice, correct, created_at) VALUES (?, ?, ?, ?, ?)").bind(run.id, index, choice, Number(correct), now)),
    context.env.DB.prepare("UPDATE trivia_solo_runs SET score = ?, submitted_at = ? WHERE id = ? AND submitted_at IS NULL").bind(score, now, run.id),
  ];
  try { await context.env.DB.batch(statements); } catch { return error("invalid_state", 409); }
  return context.json({ data: { score, correctCount: answers.filter(({ correct }) => correct).length, answers: questions.map(({ correct_index }) => correct_index) } });
});

export async function cleanupTriviaRooms(database: D1Database, now: number): Promise<void> {
  const cutoff = now - TRIVIA_ROOM_RETENTION_MS;
  await database.batch([
    database.prepare("DELETE FROM trivia_rooms WHERE created_at < ?").bind(cutoff),
    database.prepare("DELETE FROM trivia_solo_runs WHERE created_at < ?").bind(cutoff),
  ]);
}

async function loadTriviaRestaurant(database: D1Database, slug: string): Promise<TriviaRestaurant | null> {
  const row = await database.prepare(`SELECT r.id, a.plan, a.status, a.trial_ends_at, a.paid_until, a.grace_days, a.leave_reason, a.pack_advanced,
    (SELECT COUNT(*) FROM payments p WHERE p.account_id = a.id AND p.kind = 'onetime' AND p.voided_at IS NULL) AS has_onetime_payment
    FROM restaurants r JOIN accounts a ON a.id = r.account_id WHERE r.slug = ?`).bind(slug).first<TriviaRestaurant>();
  return row;
}
function rotateNicknameChoices(requested: string): string[] { const start = TRIVIA_NICKNAMES.indexOf(requested as (typeof TRIVIA_NICKNAMES)[number]); return [...TRIVIA_NICKNAMES.slice(start), ...TRIVIA_NICKNAMES.slice(0, start)]; }
async function loadPlayers(database: D1Database, roomId: string): Promise<Array<{ id: string; nickname: (typeof TRIVIA_NICKNAMES)[number] }>> {
  const result = await database.prepare("SELECT id, nickname FROM trivia_players WHERE room_id = ? ORDER BY created_at, id").bind(roomId).all<{ id: string; nickname: string }>();
  return (result.results ?? []).flatMap((player) => TRIVIA_NICKNAMES.includes(player.nickname as (typeof TRIVIA_NICKNAMES)[number]) ? [{ id: player.id, nickname: player.nickname as (typeof TRIVIA_NICKNAMES)[number] }] : []);
}
async function loadRankings(database: D1Database, roomId: string) {
  const result = await database.prepare(`SELECT p.id, p.nickname, p.score, COALESCE(SUM(a.answered_ms), 0) AS total_answer_ms
    FROM trivia_players p LEFT JOIN trivia_answers a ON a.player_id = p.id WHERE p.room_id = ? GROUP BY p.id, p.nickname, p.score`).bind(roomId).all<{ id: string; nickname: string; score: number; total_answer_ms: number }>();
  const ranked = rankTriviaPlayers((result.results ?? []).map(({ id, score, total_answer_ms }) => ({ id, score, totalAnswerMs: total_answer_ms })));
  const byId = new Map((result.results ?? []).map((row) => [row.id, row]));
  return ranked.map((player) => ({ ...player, nickname: byId.get(player.id)?.nickname ?? "" }));
}
async function loadQuestions(database: D1Database, ids: readonly number[]): Promise<TriviaQuestionRow[]> {
  if (ids.length === 0) return [];
  const marks = ids.map(() => "?").join(", ");
  const result = await database.prepare(`SELECT id, category, difficulty, question_en, question_ru, options_en, options_ru, correct_index FROM trivia_questions WHERE id IN (${marks})`).bind(...ids).all<TriviaQuestionRow>();
  const byId = new Map((result.results ?? []).map((row) => [row.id, row]));
  return ids.flatMap((id) => { const row = byId.get(id); return row === undefined ? [] : [row]; });
}
function publicQuestion(row: TriviaQuestionRow, correctIndex: number | undefined) {
  return QuestionResponseSchema.parse({ id: row.id, category: row.category, difficulty: row.difficulty, question_en: row.question_en, question_ru: row.question_ru, options_en: parseJsonArray(row.options_en), options_ru: parseJsonArray(row.options_ru), ...(correctIndex === undefined ? {} : { correct_index: correctIndex }) });
}
function parseJsonArray(value: string): string[] { const parsed: unknown = parseJson(value); return z.array(z.string()).length(4).parse(parsed); }
function parseQuestionIds(value: string, status: string): number[] {
  if (status === "lobby") return [];
  return z.array(z.number().int().positive()).length(TRIVIA_QUESTIONS_PER_GAME).parse(parseJson(value));
}
function parseJson(value: string): unknown { try { return JSON.parse(value) as unknown; } catch { return null; } }
async function json(request: Request): Promise<unknown> { try { return await request.json(); } catch { return null; } }
function error(code: string, status: number): Response { return Response.json({ error: { code } }, { status, headers: { "Cache-Control": "no-store" } }); }

type RoomRow = { id: string; restaurant_id: string; table_number: number; status: "lobby" | "playing" | "finished"; question_ids: string; started_at: number | null; expires_at: number; created_at: number };
type RoomStartRow = { id: string; restaurant_id: string; status: "lobby" | "playing" | "finished"; expires_at: number; created_at: number; pack_advanced: number; plan: "monthly" | "yearly" | "onetime"; account_status: "trial" | "active" | "unpaid" | "paused" | "cancelled"; trial_ends_at: string; paid_until: string | null; grace_days: number; leave_reason: string | null; has_onetime_payment: number };
type TriviaRestaurant = { id: string; plan: "monthly" | "yearly" | "onetime"; status: "trial" | "active" | "unpaid" | "paused" | "cancelled"; trial_ends_at: string; paid_until: string | null; grace_days: number; leave_reason: string | null; pack_advanced: number; has_onetime_payment: number };
type TriviaQuestionRow = { id: number; category: string; difficulty: "easy" | "medium" | "hard"; question_en: string; question_ru: string; options_en: string; options_ru: string; correct_index: number };
type PublicTriviaQuestion = z.infer<typeof QuestionResponseSchema>;
type SoloRunRow = { id: string; question_ids: string; score: number; submitted_at: number | null; expires_at: number };
