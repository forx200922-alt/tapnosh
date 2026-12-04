import { Hono } from "hono";
import { z } from "zod";
import { dayKey, dayNumber } from "../../shared/time";
import { addDaysToDayKey } from "../../shared/time";
import { checkLocation, buildWheel, advanceStreak, voucherStatus } from "../../shared/daily-games";
import { weightedPick } from "../../shared/random";
import { SPIN_LIMIT_PER_DEVICE_DAY, SPIN_VOUCHER_LIFETIME_MS, VOUCHER_CODE_ALPHABET, VOUCHER_DISPLAY_LIFETIME_MS, STREAK_MAX_GAP_DAYS } from "../../shared/constants";
import { openingStatus } from "../../shared/opening-hours";
import { DAY_HOURS_SCHEMA } from "../../shared/opening-hours-schema";
import { createUlid } from "../../shared/ids";
import { computeStatus } from "../admin/accounts/status";
import { findDevice } from "./device";
import { verifyTurnstile } from "./turnstile";

type DailyEnvironment = { Bindings: Env };
export const publicDailyRoutes = new Hono<DailyEnvironment>();
const SpinBodySchema = z.strictObject({ restaurant_slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy_m: z.number().finite().nonnegative(), turnstile: z.string().min(1).max(2048) });
const RiddleAnswerBodySchema = z.strictObject({ choice: z.number().int().min(0).max(3), restaurant_slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u), lat: z.number().min(-90).max(90).optional(), lng: z.number().min(-180).max(180).optional(), accuracy_m: z.number().finite().nonnegative().optional(), turnstile: z.string().min(1).max(2048) }).superRefine((body, context) => {
  const supplied = [body.lat, body.lng, body.accuracy_m].filter((value) => value !== undefined).length;
  if (supplied !== 0 && supplied !== 3) context.addIssue({ code: "custom", message: "location fields must be supplied together" });
});
const RedeemBodySchema = z.strictObject({ turnstile: z.string().min(1).max(2048) });

publicDailyRoutes.post("/spin", async (context) => {
  const parsed = SpinBodySchema.safeParse(await json(context.req.raw));
  if (!parsed.success) return error("invalid_request", 400);
  if (!await verifyTurnstile(parsed.data.turnstile, context.req.header("cf-connecting-ip") ?? null, context.env.TURNSTILE_SECRET_KEY ?? "")) return error("turnstile_failed", 403);
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return error("unauthorized", 401);
  const db = context.env.DB;
  const found = await db.prepare(`SELECT r.id AS restaurant_id, r.name AS restaurant_name, r.lat, r.lng, r.radius_m, r.hours,
      a.plan, a.status, a.trial_ends_at, a.paid_until, a.grace_days, a.leave_reason, a.pack_advanced
    FROM restaurants r JOIN accounts a ON a.id = r.account_id WHERE r.slug = ?`).bind(parsed.data.restaurant_slug).first<RestaurantContext>();
  if (found === null) return error("page_not_live", 403);
  const status = computeStatus({ plan: found.plan, status: found.status, trialEndsAt: found.trial_ends_at, paidUntil: found.paid_until, graceDays: found.grace_days, leaveReason: found.leave_reason }, dayKey(new Date()), found.plan === "onetime");
  if (!status.pageLive) return error("page_not_live", 403);
  if (!status.serverFeaturesEnabled) return error("server_features_disabled", 403);
  if (!found.pack_advanced) return error("pack_required", 403);
  const hours = parseJson(found.hours);
  if (hours === null || !DAY_HOURS_SCHEMA.safeParse(hours).success || !openingStatus(DAY_HOURS_SCHEMA.parse(hours), new Date()).open) return error("closed_now", 403);
  const today = dayKey(new Date());
  const plays = await db.prepare("SELECT COUNT(*) AS count FROM spin_plays WHERE restaurant_id = ? AND device_id = ? AND day_key = ?")
    .bind(found.restaurant_id, device.id, today).first<{ count: number }>();
  if ((plays?.count ?? 0) >= SPIN_LIMIT_PER_DEVICE_DAY) return error("spin_limit_reached", 429);
  const location = checkLocation({ lat: found.lat, lng: found.lng, radiusM: found.radius_m }, parsed.data.lat, parsed.data.lng, parsed.data.accuracy_m);
  if (location !== "ok") return error(location, 403);

  const rows = await db.prepare(`SELECT p.id, p.name, p.weight, p.daily_cap, p.is_try_again,
      (SELECT COUNT(*) FROM spin_plays s WHERE s.prize_id = p.id AND s.day_key = ?) AS wins
    FROM spin_prizes p WHERE p.restaurant_id = ? AND p.active = 1 ORDER BY p.sort`).bind(today, found.restaurant_id).all<PrizeRow>();
  const available = (rows.results ?? []).filter((prize) => Boolean(prize.is_try_again) || (prize.daily_cap === null || prize.wins < prize.daily_cap));
  if (available.length === 0) return error("invalid_state", 500);
  const winner = weightedPick(available);
  const tryAgain = available.find((prize) => Boolean(prize.is_try_again)) ?? rows.results?.find((prize) => Boolean(prize.is_try_again));
  if (tryAgain === undefined) return error("invalid_state", 500);
  const now = Date.now();
  const playId = createUlid(now);
  const voucherId = winner.is_try_again ? null : createUlid(now + 1);
  const code = voucherId === null ? null : randomCode();
  const expiresAt = voucherId === null ? null : now + SPIN_VOUCHER_LIFETIME_MS;
  const insertResult = await insertPlay(db, { playId, restaurantId: found.restaurant_id, deviceId: device.id, today, winner, voucherId, code, now, expiresAt });
  const actual = insertResult.inserted ? winner : tryAgain;
  const actualVoucherId = insertResult.inserted ? voucherId : null;
  const actualCode = insertResult.inserted ? code : null;
  const actualExpires = insertResult.inserted ? expiresAt : null;
  if (!insertResult.inserted) {
    const fallback = await db.prepare("INSERT INTO spin_plays (id, restaurant_id, device_id, day_key, prize_id, voucher_id, created_at) SELECT ?, ?, ?, ?, ?, NULL, ? WHERE (SELECT COUNT(*) FROM spin_plays WHERE restaurant_id = ? AND device_id = ? AND day_key = ?) < ?")
      .bind(createUlid(now + 2), found.restaurant_id, device.id, today, tryAgain.id, now, found.restaurant_id, device.id, today, SPIN_LIMIT_PER_DEVICE_DAY).run();
    if (fallback.meta.changes !== 1) return error("spin_limit_reached", 429);
  }
  const wheelInput = available.filter(({ is_try_again }) => !Boolean(is_try_again));
  const wheelRetry = available.find(({ is_try_again }) => Boolean(is_try_again));
  if (wheelRetry === undefined) return error("invalid_state", 500);
  const wheel = buildWheel([...wheelInput.map((item) => ({ id: item.id, name: item.name, isTryAgain: false })), { id: wheelRetry.id, name: wheelRetry.name, isTryAgain: true }], actual.id);
  const left = await db.prepare("SELECT COUNT(*) AS count FROM spin_plays WHERE restaurant_id = ? AND device_id = ? AND day_key = ?").bind(found.restaurant_id, device.id, today).first<{ count: number }>();
  return context.json({ data: { segments: wheel.segments.map(({ label }) => label), winningIndex: wheel.winningIndex, prize: actual.name, voucher: actualVoucherId === null ? null : { id: actualVoucherId, code: actualCode, expires_at: actualExpires }, spinsLeft: Math.max(0, SPIN_LIMIT_PER_DEVICE_DAY - (left?.count ?? 0)) } });
});

publicDailyRoutes.get("/vouchers", async (context) => {
  const query = z.strictObject({ restaurant_slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u) }).safeParse(context.req.query());
  if (!query.success) return error("invalid_request", 400);
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return error("unauthorized", 401);
  const rows = await context.env.DB.prepare(`SELECT v.id, v.code, v.won_at, v.expires_at, v.redeemed_at, p.name AS prize_name
    FROM vouchers v JOIN spin_prizes p ON p.id = v.prize_id JOIN restaurants r ON r.id = v.restaurant_id
    WHERE v.restaurant_id = (SELECT id FROM restaurants WHERE slug = ?) AND v.device_id = ? ORDER BY v.won_at DESC`)
    .bind(query.data.restaurant_slug, device.id).all<VoucherRow>();
  const now = Date.now();
  const today = dayKey(new Date());
  const spins = await context.env.DB.prepare(`SELECT COUNT(*) AS count FROM spin_plays WHERE device_id = ? AND day_key = ?
    AND restaurant_id = (SELECT id FROM restaurants WHERE slug = ?)`)
    .bind(device.id, today, query.data.restaurant_slug).first<{ count: number }>();
  return context.json({ data: { vouchers: (rows.results ?? []).map((row) => ({ id: row.id, code: row.code, prizeName: row.prize_name, wonAt: row.won_at, expiresAt: row.expires_at, status: voucherStatus(row.expires_at, row.redeemed_at, now) })), spinsLeft: Math.max(0, SPIN_LIMIT_PER_DEVICE_DAY - (spins?.count ?? 0)) } });
});

publicDailyRoutes.post("/vouchers/:id/redeem", async (context) => {
  const params = z.strictObject({ id: z.string().min(1).max(80) }).safeParse(context.req.param());
  const body = RedeemBodySchema.safeParse(await json(context.req.raw));
  if (!params.success || !body.success) return error("invalid_request", 400);
  if (!await verifyTurnstile(body.data.turnstile, context.req.header("cf-connecting-ip") ?? null, context.env.TURNSTILE_SECRET_KEY ?? "")) return error("turnstile_failed", 403);
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return error("unauthorized", 401);
  const now = Date.now();
  const displayUntil = now + VOUCHER_DISPLAY_LIFETIME_MS;
  const result = await context.env.DB.prepare(`UPDATE vouchers SET redeemed_at = ? WHERE id = ? AND device_id = ? AND redeemed_at IS NULL AND expires_at > ?`)
    .bind(now, params.data.id, device.id, now).run();
  if (result.meta.changes !== 1) {
    const row = await context.env.DB.prepare("SELECT expires_at, redeemed_at FROM vouchers WHERE id = ? AND device_id = ?").bind(params.data.id, device.id).first<{ expires_at: number; redeemed_at: number | null }>();
    if (row === null) return error("not_found", 404);
    return error(row.redeemed_at !== null ? "voucher_used" : "voucher_expired", 409);
  }
  const row = await context.env.DB.prepare("SELECT v.code, p.name AS prize_name FROM vouchers v JOIN spin_prizes p ON p.id = v.prize_id WHERE v.id = ? AND v.device_id = ?").bind(params.data.id, device.id).first<{ code: string; prize_name: string }>();
  if (row === null) return error("not_found", 404);
  return context.json({ data: { code: row.code, prizeName: row.prize_name, redeemedAt: now, displayUntil } });
});

publicDailyRoutes.get("/riddle/today", async (context) => {
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return error("unauthorized", 401);
  const now = new Date();
  const today = dayKey(now);
  const total = await context.env.DB.prepare("SELECT COUNT(*) AS count FROM riddles").first<{ count: number }>();
  const count = total?.count ?? 0;
  if (count < 1) return error("invalid_state", 500);
  const todayId = (dayNumber(today) % count) + 1;
  const yesterday = addDaysToDayKey(today, -1);
  const yesterdayId = (dayNumber(yesterday) % count) + 1;
  const [riddle, attempt, prior, streak] = await Promise.all([
    context.env.DB.prepare("SELECT id, question_en, question_ru, options_en, options_ru, hint_en, hint_ru FROM riddles WHERE id = ?").bind(todayId).first<RiddleRow>(),
    context.env.DB.prepare("SELECT chosen_index, correct FROM riddle_attempts WHERE device_id = ? AND day_key = ?").bind(device.id, today).first<{ chosen_index: number; correct: number }>(),
    context.env.DB.prepare("SELECT question_en, question_ru, options_en, options_ru, correct_index, explanation_en, explanation_ru FROM riddles WHERE id = ?").bind(yesterdayId).first<RiddleAnswerRow>(),
    context.env.DB.prepare("SELECT current_streak, best_streak, last_counted_day FROM streaks WHERE device_id = ?").bind(device.id).first<{ current_streak: number; best_streak: number; last_counted_day: string | null }>(),
  ]);
  if (riddle === null) return error("invalid_state", 500);
  const answer = attempt === null ? null : await context.env.DB.prepare("SELECT correct_index, explanation_en, explanation_ru FROM riddles WHERE id = ?").bind(todayId).first<{ correct_index: number; explanation_en: string; explanation_ru: string }>();
  return context.json({ data: { riddle: { ...riddle, options_en: parseJson(riddle.options_en), options_ru: parseJson(riddle.options_ru) }, attempt, answer, yesterday: prior === null ? null : { ...prior, options_en: parseJson(prior.options_en), options_ru: parseJson(prior.options_ru) }, streak: streak?.current_streak ?? 0, bestStreak: streak?.best_streak ?? 0 } });
});

publicDailyRoutes.post("/riddle/answer", async (context) => {
  const parsed = RiddleAnswerBodySchema.safeParse(await json(context.req.raw));
  if (!parsed.success) return error("invalid_request", 400);
  if (!await verifyTurnstile(parsed.data.turnstile, context.req.header("cf-connecting-ip") ?? null, context.env.TURNSTILE_SECRET_KEY ?? "")) return error("turnstile_failed", 403);
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return error("unauthorized", 401);
  const today = dayKey(new Date());
  const db = context.env.DB;
  const already = await db.prepare("SELECT 1 AS yes FROM riddle_attempts WHERE device_id = ? AND day_key = ?").bind(device.id, today).first<{ yes: number }>();
  if (already !== null) return error("already_answered", 409);
  const total = await db.prepare("SELECT COUNT(*) AS count FROM riddles").first<{ count: number }>();
  const count = total?.count ?? 0;
  if (count < 1) return error("invalid_state", 500);
  const id = (dayNumber(today) % count) + 1;
  const riddle = await db.prepare("SELECT correct_index, explanation_en, explanation_ru FROM riddles WHERE id = ?").bind(id).first<{ correct_index: number; explanation_en: string; explanation_ru: string }>();
  if (riddle === null) return error("invalid_state", 500);
  let onsite = false;
  if (parsed.data.lat !== undefined && parsed.data.lng !== undefined && parsed.data.accuracy_m !== undefined) {
    const found = await db.prepare(`SELECT r.lat, r.lng, r.radius_m, a.pack_advanced, a.plan, a.status, a.trial_ends_at, a.paid_until, a.grace_days, a.leave_reason
      FROM restaurants r JOIN accounts a ON a.id = r.account_id WHERE r.slug = ?`).bind(parsed.data.restaurant_slug).first<LocationContext>();
    if (found !== null) {
      const pageStatus = computeStatus({ plan: found.plan, status: found.status, trialEndsAt: found.trial_ends_at, paidUntil: found.paid_until, graceDays: found.grace_days, leaveReason: found.leave_reason }, today, found.plan === "onetime");
      onsite = pageStatus.pageLive && found.pack_advanced && checkLocation({ lat: found.lat, lng: found.lng, radiusM: found.radius_m }, parsed.data.lat, parsed.data.lng, parsed.data.accuracy_m) === "ok";
    }
  }
  const now = Date.now();
  const correct = parsed.data.choice === riddle.correct_index;
  try {
    await db.prepare("INSERT INTO riddle_attempts (device_id, day_key, riddle_id, chosen_index, correct, at_restaurant, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(device.id, today, id, parsed.data.choice, Number(correct), Number(onsite), now).run();
  } catch { return error("already_answered", 409); }
  let current = 0;
  let best = 0;
  if (onsite) {
    const currentStreak = await db.prepare("SELECT current_streak, best_streak, last_counted_day FROM streaks WHERE device_id = ?").bind(device.id).first<{ current_streak: number; best_streak: number; last_counted_day: string | null }>();
    const streakSetting = await db.prepare("SELECT value FROM settings WHERE key = 'streak_max_gap_days'").first<{ value: string }>();
    const configuredGap = streakSetting === null ? null : z.number().int().positive().safeParse(parseJson(streakSetting.value));
    const maxGapDays = configuredGap?.success ? configuredGap.data : STREAK_MAX_GAP_DAYS;
    const next = advanceStreak({ current: currentStreak?.current_streak ?? 0, best: currentStreak?.best_streak ?? 0, lastCountedDay: currentStreak?.last_counted_day ?? null }, today, maxGapDays);
    await db.prepare(`INSERT INTO streaks (device_id, current_streak, best_streak, last_counted_day) VALUES (?, ?, ?, ?)
      ON CONFLICT(device_id) DO UPDATE SET current_streak = excluded.current_streak, best_streak = excluded.best_streak, last_counted_day = excluded.last_counted_day`)
      .bind(device.id, next.current, next.best, today).run();
    current = next.current;
    best = next.best;
  } else {
    const stored = await db.prepare("SELECT current_streak, best_streak FROM streaks WHERE device_id = ?").bind(device.id).first<{ current_streak: number; best_streak: number }>();
    current = stored?.current_streak ?? 0;
    best = stored?.best_streak ?? 0;
  }
  return context.json({ data: { correct, correctIndex: riddle.correct_index, explanation_en: riddle.explanation_en, explanation_ru: riddle.explanation_ru, streak: current, bestStreak: best, counted: onsite } });
});

export async function insertPlay(db: D1Database, input: { playId: string; restaurantId: string; deviceId: string; today: string; winner: PrizeRow; voucherId: string | null; code: string | null; now: number; expiresAt: number | null }): Promise<{ inserted: boolean }> {
  if (input.voucherId === null || input.code === null || input.expiresAt === null) {
    const result = await db.prepare(`INSERT INTO spin_plays (id, restaurant_id, device_id, day_key, prize_id, voucher_id, created_at)
      SELECT ?, ?, ?, ?, ?, NULL, ? WHERE (SELECT COUNT(*) FROM spin_plays WHERE prize_id = ? AND day_key = ?) < COALESCE(?, 2147483647)
      AND (SELECT COUNT(*) FROM spin_plays WHERE restaurant_id = ? AND device_id = ? AND day_key = ?) < ?`)
      .bind(input.playId, input.restaurantId, input.deviceId, input.today, input.winner.id, input.now, input.winner.id, input.today, input.winner.daily_cap, input.restaurantId, input.deviceId, input.today, SPIN_LIMIT_PER_DEVICE_DAY).run();
    return { inserted: result.meta.changes === 1 };
  }
  const results = await db.batch([
    db.prepare(`INSERT INTO vouchers (id, restaurant_id, device_id, prize_id, code, won_at, expires_at, created_at)
      SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM spin_plays WHERE prize_id = ? AND day_key = ?) < COALESCE(?, 2147483647)
      AND (SELECT COUNT(*) FROM spin_plays WHERE restaurant_id = ? AND device_id = ? AND day_key = ?) < ?`)
      .bind(input.voucherId, input.restaurantId, input.deviceId, input.winner.id, input.code, input.now, input.expiresAt, input.now, input.winner.id, input.today, input.winner.daily_cap, input.restaurantId, input.deviceId, input.today, SPIN_LIMIT_PER_DEVICE_DAY),
    db.prepare(`INSERT INTO spin_plays (id, restaurant_id, device_id, day_key, prize_id, voucher_id, created_at)
      SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM vouchers WHERE id = ?)
      AND (SELECT COUNT(*) FROM spin_plays WHERE restaurant_id = ? AND device_id = ? AND day_key = ?) < ?`)
      .bind(input.playId, input.restaurantId, input.deviceId, input.today, input.winner.id, input.voucherId, input.now, input.voucherId, input.restaurantId, input.deviceId, input.today, SPIN_LIMIT_PER_DEVICE_DAY),
  ]);
  return { inserted: results[1]?.meta.changes === 1 };
}

function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return [...bytes].map((byte) => VOUCHER_CODE_ALPHABET[byte % VOUCHER_CODE_ALPHABET.length]!).join("");
}
function parseJson(value: string | null): unknown { if (value === null) return null; try { return JSON.parse(value) as unknown; } catch { return null; } }
async function json(request: Request): Promise<unknown> { try { return await request.json(); } catch { return null; } }
function error(code: string, status: number): Response { return Response.json({ error: { code } }, { status, headers: { "Cache-Control": "no-store" } }); }

type RestaurantContext = { restaurant_id: string; restaurant_name: string; lat: number | null; lng: number | null; radius_m: number; hours: string | null; plan: "monthly" | "yearly" | "onetime"; status: "trial" | "active" | "unpaid" | "paused" | "cancelled"; trial_ends_at: string; paid_until: string | null; grace_days: number; leave_reason: string | null; pack_advanced: boolean };
type LocationContext = { lat: number | null; lng: number | null; radius_m: number; plan: "monthly" | "yearly" | "onetime"; status: "trial" | "active" | "unpaid" | "paused" | "cancelled"; trial_ends_at: string; paid_until: string | null; grace_days: number; leave_reason: string | null; pack_advanced: boolean };
type PrizeRow = { id: string; name: string; weight: number; daily_cap: number | null; is_try_again: number; wins: number };
type VoucherRow = { id: string; code: string; won_at: number; expires_at: number; redeemed_at: number | null; prize_name: string };
type RiddleRow = { id: number; question_en: string; question_ru: string; options_en: string; options_ru: string; hint_en: string; hint_ru: string };
type RiddleAnswerRow = RiddleRow & { correct_index: number; explanation_en: string; explanation_ru: string };
