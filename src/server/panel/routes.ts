import { and, asc, eq, gte, isNotNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono, type MiddlewareHandler } from "hono";
import { z } from "zod";
import { addDaysToDayKey, dayKey } from "../../shared/time";
import { en } from "../../shared/i18n/en";
import { accounts, dishHearts, dishes, events, phaseOneSchema, restaurants } from "../lib/schema";
import { authSchema, user } from "../lib/auth-schema";
import { createAuth } from "../lib/auth";
import { dayStartUtc, getPanelRestaurantAccess, startDayForRange, type PanelActor } from "./access";
import { panelMenuRoutes } from "./menu-routes";
import { panelContentRoutes } from "./content-routes";
import { panelUploadRoutes } from "./upload-routes";
import { panelGameRoutes } from "./game-routes";
import { panelSpinPrizeRoutes } from "./spin-prizes";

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
  return next();
};

panelApi.use("*", authenticateOwner);
panelApi.use("*", sameOriginMutation);
panelApi.route("/restaurants", panelMenuRoutes);
panelApi.route("/restaurants", panelContentRoutes);
panelApi.route("/uploads", panelUploadRoutes);
panelApi.route("/restaurants", panelSpinPrizeRoutes);
panelApi.route("/", panelGameRoutes);

panelApi.get("/session", async (context) => {
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const actor = context.get("actor");
  const account = await db.select({ id: accounts.id, businessName: accounts.businessName, plan: accounts.plan, paidUntil: accounts.paidUntil, packBasic: accounts.packBasic, packPremium: accounts.packPremium, packAdvanced: accounts.packAdvanced })
    .from(accounts).where(eq(accounts.id, actor.accountId)).get();
  if (account === undefined) return apiError("not_found", 404);
  return context.json(SessionResponseSchema.parse({ data: { mustChangePassword: actor.mustChangePassword, account } }));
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
    .from(restaurants).where(eq(restaurants.accountId, actor.accountId)).orderBy(asc(restaurants.name)).all();
  return context.json(RestaurantsResponseSchema.parse({ data: { items: rows } }));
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

const SessionResponseSchema = z.object({ data: z.object({ mustChangePassword: z.boolean(), account: z.object({ id: z.string(), businessName: z.string(), plan: z.string(), paidUntil: z.string().nullable(), packBasic: z.boolean(), packPremium: z.boolean(), packAdvanced: z.boolean() }) }) });
const RestaurantsResponseSchema = z.object({ data: z.object({ items: z.array(z.object({ id: z.string(), name: z.string(), slug: z.string(), accountId: z.string() })) }) });
const StatsResponseSchema = z.object({ data: z.object({
  card_taps: z.number(), page_opens: z.number(), unique_devices: z.number(), menu_opens: z.number(), quiz_completions: z.number(), spins: z.number(),
  vouchers_won: z.number(), vouchers_redeemed: z.number(), riddle_plays: z.number(), trivia_games: z.number(),
  most_loved: z.array(z.object({ id: z.string(), name: z.string(), hearts: z.number() })), taps_by_day: z.array(z.object({ day: z.string(), taps: z.number() })),
}) });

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
