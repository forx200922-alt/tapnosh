import { and, asc, desc, eq, gte, isNotNull, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono, type MiddlewareHandler } from "hono";
import { z } from "zod";
import { addDaysToDayKey, dayKey, dayNumber } from "../../shared/time";
import { en } from "../../shared/i18n/en";
import { accounts, dishHearts, dishes, events, phaseOneSchema, restaurantFeedback, restaurants } from "../lib/schema";
import { loadEnabledAccountFeatures } from "../admin/accounts/feature-repository";
import { authSchema, user } from "../lib/auth-schema";
import { createAuth } from "../lib/auth";
import { dayStartUtc, getPanelRestaurantAccess, startDayForRange, type PanelActor } from "./access";
import { accountBillingSnapshot } from "../admin/accounts/billing-repository";
import { panelMenuRoutes } from "./menu-routes";
import { panelContentRoutes } from "./content-routes";
import { panelUploadRoutes } from "./upload-routes";
import { createWebsitePageRoutes } from "../admin/website";
import { panelGameRoutes } from "./game-routes";
import { panelSpinPrizeRoutes } from "./spin-prizes";
import { pricing } from "../../config/pricing";
import { invalidateRestaurantConfigCache } from "../public/config-cache";

type PanelEnvironment = { Bindings: Env; Variables: { actor: PanelActor } };
export const panelApi = new Hono<PanelEnvironment>();

const authenticateOwner: MiddlewareHandler<PanelEnvironment> = async (context, next) => {
  const auth = createAuth(context.env);
  const session = await auth.api.getSession({ headers: context.req.raw.headers });
  if (session === null) return apiError("unauthorized", 401);
  const authDb = drizzle(context.env.DB, { schema: authSchema });
  const row = await authDb.select({ id: user.id, role: user.role, accountId: user.accountId, mustChangePassword: user.mustChangePassword })
    .from(user).where(eq(user.id, session.user.id)).get();
  if (row?.role !== "owner" || row.accountId === null) return apiError("forbidden", 403);
  context.set("actor", { id: row.id, role: "owner", accountId: row.accountId, mustChangePassword: row.mustChangePassword });
  return next();
};

const sameOriginMutation: MiddlewareHandler<PanelEnvironment> = async (context, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(context.req.method)) return next();
  const origin = context.req.header("origin");
  if (origin === undefined || context.env.BASE_URL === undefined || origin !== new URL(context.env.BASE_URL).origin) return apiError("forbidden", 403);
  if (context.req.path.endsWith("/password")) return next();
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const actor = context.get("actor");
  const account = await db.select().from(accounts).where(eq(accounts.id, actor.accountId)).get();
  if (account === undefined) return apiError("not_found", 404);
  const billing = await accountBillingSnapshot(context.env.DB, account);
  if (billing.status === "blocked" || billing.status === "paused_manual") return apiError("billing_locked", 402);
  const restaurantId = await mutationRestaurantId(context.req.raw);
  await next();
  if (context.res.ok && restaurantId !== null) await invalidateRestaurantConfigCache(context.env.DB, context.env.BASE_URL, restaurantId);
};

async function mutationRestaurantId(request: Request): Promise<string | null> {
  const routeId = new URL(request.url).pathname.match(/^\/api\/panel\/restaurants\/([^/]+)/u)?.[1];
  if (routeId !== undefined) { try { return decodeURIComponent(routeId); } catch { return null; } }
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const form = await request.clone().formData();
      const value = form.get("restaurant_id");
      return typeof value === "string" && value.length > 0 ? value : null;
    }
    const payload: unknown = await request.clone().json();
    if (typeof payload !== "object" || payload === null) return null;
    const record = payload as Record<string, unknown>;
    const value = record.restaurant_id ?? record.restaurantId;
    return typeof value === "string" && value.length > 0 ? value : null;
  } catch { return null; }
}

panelApi.use("*", authenticateOwner);
panelApi.use("*", sameOriginMutation);
panelApi.route("/restaurants", panelMenuRoutes);
panelApi.route("/", createWebsitePageRoutes(true));
panelApi.route("/restaurants", panelContentRoutes);
panelApi.route("/uploads", panelUploadRoutes);
panelApi.route("/restaurants", panelSpinPrizeRoutes);
panelApi.route("/", panelGameRoutes);

panelApi.get("/session", async (context) => {
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const actor = context.get("actor");
  const account = await db.select()
    .from(accounts).where(eq(accounts.id, actor.accountId)).get();
  if (account === undefined) return apiError("not_found", 404);
  const todayKey = dayKey(new Date());
  const billing = await accountBillingSnapshot(context.env.DB, account, todayKey);
  const billingStatus = billing.status === "grace" ? "due" : billing.status === "blocked" ? "overdue" : billing.status === "paused_manual" ? "paused" : billing.status === "one_time" ? "active" : billing.status;
  const billingDaysRemaining = billing.status === "grace" && billing.blockedFrom !== null
    ? Math.max(0, dayNumber(billing.blockedFrom) - dayNumber(todayKey)) : 0;
  const cardCount = await context.env.DB.prepare("SELECT COUNT(*) AS total FROM cards c JOIN restaurants r ON r.id = c.restaurant_id WHERE r.account_id = ? AND c.status = 'active'").bind(account.id).first<{ total: number }>();
  const amountDueRs = (cardCount?.total ?? 0) * (account.plan === "yearly" ? pricing.base.yearlyPerCard : pricing.base.monthlyPerCard);
  const enabledFeatures = [...await loadEnabledAccountFeatures(context.env.DB, account)];
  return context.json(SessionResponseSchema.parse({ data: { mustChangePassword: actor.mustChangePassword, account: { ...account, paidUntil: billing.paidUntil, billingStatus, billingDaysRemaining, amountDueRs, enabledFeatures } } }));
});

const PasswordChangeSchema = z.strictObject({ current: z.string().min(1).max(256), new: z.string().min(10).max(256) });
panelApi.post("/password", async (context) => {
  const parsed = PasswordChangeSchema.safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const auth = createAuth(context.env);
  try {
    const result = await auth.api.changePassword({
      body: { currentPassword: parsed.data.current, newPassword: parsed.data.new, revokeOtherSessions: true },
      headers: context.req.raw.headers,
    });
    return context.json({ data: { changed: true, token: result.token ?? null } });
  } catch { return apiError("invalid_credentials", 401); }
});

panelApi.get("/restaurants", async (context) => {
  const actor = context.get("actor");
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const rows = await db.select({ id: restaurants.id, name: restaurants.name, slug: restaurants.slug, accountId: restaurants.accountId })
    .from(restaurants).where(and(eq(restaurants.accountId, actor.accountId), isNull(restaurants.deletedAt))).orderBy(asc(restaurants.name)).all();
  return context.json(RestaurantsResponseSchema.parse({ data: { items: rows } }));
});

panelApi.get("/feedback", async (context) => {
  const query = z.strictObject({ restaurant_id: z.string().min(1), rating: z.enum(["all", "1", "2", "3", "4", "5"]).default("all") }).safeParse(context.req.query());
  if (!query.success) return apiError("invalid_request", 400);
  const access = await getPanelRestaurantAccess(context.env.DB, query.data.restaurant_id, context.get("actor").accountId, "feedback");
  if (!access.ok) return apiError(access.code, access.code === "not_found" ? 404 : 403);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const where = query.data.rating === "all" ? eq(restaurantFeedback.restaurantId, access.restaurant.id)
    : and(eq(restaurantFeedback.restaurantId, access.restaurant.id), eq(restaurantFeedback.rating, Number(query.data.rating)));
  const rows = await db.select().from(restaurantFeedback).where(where).orderBy(desc(restaurantFeedback.createdAt)).limit(100).all();
  const response = FeedbackListResponseSchema.parse({ data: { items: rows.map((row) => ({ id: row.id, rating: row.rating, message: row.message, name: row.name, tableNumber: row.tableNumber, createdAt: row.createdAt.getTime() })) } });
  return context.json(response, 200, { "Cache-Control": "no-store" });
});

panelApi.get("/trivia-leaderboard", async (context) => {
  const query = z.strictObject({ restaurant_id: z.string().min(1), range: z.enum(["today", "all"]).default("today") }).safeParse(context.req.query());
  if (!query.success) return apiError("invalid_request", 400);
  const access = await getPanelRestaurantAccess(context.env.DB, query.data.restaurant_id, context.get("actor").accountId, "table_trivia");
  if (!access.ok) return apiError(access.code, access.code === "not_found" ? 404 : 403);
  const since = query.data.range === "today" ? dayStartUtc(dayKey(new Date())) : 0;
  const rows = await context.env.DB.prepare(`SELECT p.nickname, p.score, r.table_number AS tableNumber, r.created_at AS createdAt
    FROM trivia_players p JOIN trivia_rooms r ON r.id = p.room_id
    WHERE r.restaurant_id = ? AND r.status = 'finished' AND r.created_at >= ?
    ORDER BY p.score DESC, r.created_at DESC, p.id ASC LIMIT 10`).bind(access.restaurant.id, since)
    .all<{ nickname: string; score: number; tableNumber: number; createdAt: number }>();
  return context.json(z.strictObject({ data: z.strictObject({ items: z.array(z.strictObject({ nickname: z.string(), score: z.number().int().nonnegative(), tableNumber: z.number().int().positive(), createdAt: z.number().int() })) }) })
    .parse({ data: { items: rows.results ?? [] } }), 200, { "Cache-Control": "no-store" });
});

panelApi.get("/stats", async (context) => {
  const query = z.strictObject({ restaurant_id: z.string().min(1), range: z.enum(["7", "30"]).default("7") }).safeParse(context.req.query());
  if (!query.success) return apiError("invalid_request", 400);
  const actor = context.get("actor");
  const restaurant = await getPanelRestaurantAccess(context.env.DB, query.data.restaurant_id, actor.accountId);
  if (!restaurant.ok) return apiError(restaurant.code, restaurant.code === "not_found" ? 404 : 403);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const range = Number(query.data.range) as 7 | 30;
  const firstDay = startDayForRange(range);
  const since = dayStartUtc(firstDay);
  const rows = await db.select({ type: events.type, count: sql<number>`count(*)`, devices: sql<number>`count(distinct ${events.deviceId})` })
    .from(events).where(and(eq(events.restaurantId, restaurant.restaurant.id), gte(events.createdAt, new Date(since))))
    .groupBy(events.type).all();
  const counts = new Map(rows.map((row) => [row.type, Number(row.count)]));
  const uniqueDevices = await db.select({ count: sql<number>`count(distinct ${events.deviceId})` }).from(events)
    .where(and(eq(events.restaurantId, restaurant.restaurant.id), eq(events.type, "page_open"), isNotNull(events.deviceId), gte(events.createdAt, new Date(since)))).get();
  const tapRows = await db.select({ createdAt: events.createdAt }).from(events)
    .where(and(eq(events.restaurantId, restaurant.restaurant.id), eq(events.type, "tap"), gte(events.createdAt, new Date(since)))).all();
  const tapsByDay = new Map<string, number>();
  for (let offset = 0; offset < range; offset += 1) tapsByDay.set(addDay(firstDay, offset), 0);
  for (const row of tapRows) {
    const key = dayKey(row.createdAt);
    tapsByDay.set(key, (tapsByDay.get(key) ?? 0) + 1);
  }
  const heartRows = await db.select({ dishId: dishes.id, sort: dishes.sort, nameEn: dishes.nameEn, count: sql<number>`count(${dishHearts.deviceId})` })
    .from(dishes).leftJoin(dishHearts, eq(dishHearts.dishId, dishes.id))
    .where(eq(dishes.restaurantId, restaurant.restaurant.id)).groupBy(dishes.id).orderBy(asc(dishes.sort)).all();
  const topLoved = heartRows
    .sort((left, right) => Number(right.count) - Number(left.count) || left.sort - right.sort).slice(0, 5)
    .map(({ dishId, nameEn, count }) => ({ id: dishId, name: nameEn, hearts: Number(count) }));
  const result = {
    card_taps: counts.get("tap") ?? 0,
    page_opens: counts.get("page_open") ?? 0,
    unique_devices: Number(uniqueDevices?.count ?? 0),
    menu_opens: counts.get("menu_open") ?? 0,
    quiz_completions: counts.get("quiz_done") ?? 0,
    spins: counts.get("spin") ?? 0,
    vouchers_won: 0,
    vouchers_redeemed: 0,
    riddle_plays: counts.get("riddle") ?? 0,
    trivia_games: counts.get("trivia_start") ?? 0,
    most_loved: topLoved,
    taps_by_day: [...tapsByDay].map(([day, taps]) => ({ day, taps })),
  };
  return context.json(StatsResponseSchema.parse({ data: result }));
});

function addDay(day: string, offset: number): string {
  return addDaysToDayKey(day, offset);
}

const SessionResponseSchema = z.object({ data: z.object({ mustChangePassword: z.boolean(), account: z.object({ id: z.string(), businessName: z.string(), plan: z.string(), paidUntil: z.string().nullable(), packBasic: z.boolean(), packPremium: z.boolean(), packAdvanced: z.boolean(), billingStatus: z.enum(["trial", "active", "due", "overdue", "paused"]), billingDaysRemaining: z.number().int().nonnegative(), amountDueRs: z.number().int().nonnegative(), enabledFeatures: z.array(z.string()) }) }) });
const RestaurantsResponseSchema = z.object({ data: z.object({ items: z.array(z.object({ id: z.string(), name: z.string(), slug: z.string(), accountId: z.string() })) }) });
const StatsResponseSchema = z.object({ data: z.object({
  card_taps: z.number(), page_opens: z.number(), unique_devices: z.number(), menu_opens: z.number(), quiz_completions: z.number(), spins: z.number(),
  vouchers_won: z.number(), vouchers_redeemed: z.number(), riddle_plays: z.number(), trivia_games: z.number(),
  most_loved: z.array(z.object({ id: z.string(), name: z.string(), hearts: z.number() })), taps_by_day: z.array(z.object({ day: z.string(), taps: z.number() })),
}) });
const FeedbackListResponseSchema = z.strictObject({ data: z.strictObject({ items: z.array(z.strictObject({ id: z.string(), rating: z.number().int().min(1).max(5), message: z.string(), name: z.string().nullable(), tableNumber: z.number().int().nullable(), createdAt: z.number().int() })) }) });

function apiError(code: string, status: number): Response {
  const messages: Record<string, string> = {
    unauthorized: en.unauthorized,
    forbidden: en.forbidden,
    not_found: en.notFound,
    invalid_request: en.invalidRequest,
    pack_required: en.packRequired,
    server_features_disabled: en.serverFeaturesDisabled,
    invalid_credentials: en.invalidCredentials,
  };
  return Response.json({ error: { code, message: messages[code] ?? en.serverError } }, { status });
}

async function parseJson(request: Request): Promise<unknown> { try { return await request.clone().json(); } catch { return null; } }

export type { PanelEnvironment };
