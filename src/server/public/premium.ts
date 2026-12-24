import { and, asc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { HEARTS_PER_MINUTE_LIMIT, MOST_LOVED_DISH_COUNT, MOST_LOVED_MIN_HEARTS } from "../../shared/constants";
import { isDealLive } from "../../shared/deals";
import { mostLovedDishIds } from "../../shared/menu";
import { createUlid } from "../../shared/ids";
import { dayKey } from "../../shared/time";
import { en } from "../../shared/i18n/en";
import { accounts, deals, dishHearts, dishes, menuCategories, paymentDetails, phaseOneSchema, restaurants, testimonials } from "../lib/schema";
import { accountBillingSnapshot } from "../admin/accounts/billing-repository";
import { loadEnabledAccountFeatures } from "../admin/accounts/feature-repository";
import type { FeatureKey } from "../../shared/entitlements";
import { findDevice } from "./device";

type PublicEnvironment = { Bindings: Env };
export const publicPremiumRoutes = new Hono<PublicEnvironment>();

publicPremiumRoutes.get("/restaurants/:slug/menu", async (context) => {
  const access = await getRestaurant(context.env.DB, context.req.param("slug"), "menu");
  if (!access.ok) return apiError(access.code);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const categories = await db.select({ id: menuCategories.id, nameEn: menuCategories.nameEn, nameRu: menuCategories.nameRu, sort: menuCategories.sort })
    .from(menuCategories).where(eq(menuCategories.restaurantId, access.restaurant.id)).orderBy(asc(menuCategories.sort)).all();
  const rows = await db.select().from(dishes).where(eq(dishes.restaurantId, access.restaurant.id)).orderBy(asc(dishes.sort)).all();
  const related = await context.env.DB.prepare(`SELECT r.dish_id AS dishId, r.related_dish_id AS relatedId
    FROM dish_related r JOIN dishes source ON source.id = r.dish_id
    JOIN dishes target ON target.id = r.related_dish_id
    WHERE source.restaurant_id = ? AND target.restaurant_id = ? AND target.available = 1
    ORDER BY r.sort`).bind(access.restaurant.id, access.restaurant.id).all();
  const relatedRows = z.array(z.object({ dishId: z.string(), relatedId: z.string() })).parse(related.results ?? []);
  const relatedByDish = new Map<string, string[]>();
  for (const row of relatedRows) relatedByDish.set(row.dishId, [...(relatedByDish.get(row.dishId) ?? []), row.relatedId]);
  const heartRows = await db.select({ dishId: dishHearts.dishId, count: sql.raw("count(*)") }).from(dishHearts)
    .innerJoin(dishes, eq(dishes.id, dishHearts.dishId)).where(eq(dishes.restaurantId, access.restaurant.id)).groupBy(dishHearts.dishId).all();
  const heartCounts = new Map(heartRows.map(({ dishId, count }) => [dishId, Number(count)]));
  const menuRows = rows.map((item) => ({
    id: item.id, categoryId: item.categoryId, nameEn: item.nameEn, nameRu: item.nameRu,
    descriptionEn: item.descriptionEn, descriptionRu: item.descriptionRu, priceRs: item.priceRs,
    photoUrl480: item.photoKey480 === null ? null : variantUrl(new URL(context.req.url).origin, item.photoKey480, 480),
    photoUrl960: item.photoKey960 === null ? null : variantUrl(new URL(context.req.url).origin, item.photoKey960, 960),
    tags: parseTags(item.tags), bestSeller: item.bestSeller, available: item.available, sort: item.sort,
    heartCount: heartCounts.get(item.id) ?? 0, relatedDishIds: relatedByDish.get(item.id) ?? [],
  }));
  const ids = mostLovedDishIds(rows, heartCounts, MOST_LOVED_MIN_HEARTS, MOST_LOVED_DISH_COUNT);
  context.header("Cache-Control", "no-store");
  return context.json(MenuResponseSchema.parse({ data: { categories, dishes: menuRows, mostLovedIds: ids } }));
});

publicPremiumRoutes.post("/hearts/mine", async (context) => {
  const parsed = RestaurantSlugBody.safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request");
  const access = await getRestaurant(context.env.DB, parsed.data.restaurant_slug, "menu");
  if (!access.ok) return apiError(access.code);
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return apiError("unauthorized");
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const rows = await db.select({ id: dishHearts.dishId }).from(dishHearts)
    .innerJoin(dishes, eq(dishes.id, dishHearts.dishId))
    .where(and(eq(dishes.restaurantId, access.restaurant.id), eq(dishHearts.deviceId, device.id))).all();
  return context.json({ data: { dishIds: rows.map(({ id }) => id) } });
});

publicPremiumRoutes.post("/dishes/:dishId/heart", async (context) => {
  const parsed = HeartBodySchema.safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request");
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return apiError("unauthorized");
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const dish = await db.select({ item: dishes, restaurant: restaurants }).from(dishes)
    .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId)).where(eq(dishes.id, context.req.param("dishId"))).get();
  if (dish === undefined) return apiError("not_found");
  const access = await getRestaurant(context.env.DB, dish.restaurant.slug, "menu");
  if (!access.ok) return apiError(access.code);
  const now = Date.now();
  const recent = await context.env.DB.prepare("SELECT COUNT(*) AS count FROM events WHERE device_id = ? AND type = 'heart' AND created_at >= ?")
    .bind(device.id, now - 60_000).first<{ count: number }>();
  if (Number(recent?.count ?? 0) >= HEARTS_PER_MINUTE_LIMIT) return apiError("rate_limited");
  const inserted = await context.env.DB.prepare("INSERT OR IGNORE INTO dish_hearts (dish_id, device_id, created_at) VALUES (?, ?, ?)")
    .bind(dish.item.id, device.id, now).run();
  const hearted = inserted.meta.changes > 0;
  if (!hearted) await context.env.DB.prepare("DELETE FROM dish_hearts WHERE dish_id = ? AND device_id = ?").bind(dish.item.id, device.id).run();
  await context.env.DB.prepare("INSERT INTO events (id, restaurant_id, card_id, device_id, type, meta, created_at) VALUES (?, ?, NULL, ?, 'heart', NULL, ?)")
    .bind(createUlid(now), dish.restaurant.id, device.id, now).run();
  const count = await db.select({ count: sql.raw("count(*)") }).from(dishHearts).where(eq(dishHearts.dishId, dish.item.id)).get();
  return context.json(HeartResponseSchema.parse({ data: { hearted, count: Number(count?.count ?? 0) } }));
});

publicPremiumRoutes.get("/restaurants/:slug/deals", async (context) => {
  const access = await getRestaurant(context.env.DB, context.req.param("slug"), "deals");
  if (!access.ok) return apiError(access.code);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const today = dayKey(new Date());
  const rows = await db.select().from(deals).where(and(eq(deals.restaurantId, access.restaurant.id), eq(deals.active, true)))
    .orderBy(asc(deals.endsOn), asc(deals.title)).all();
  const activeDeals = rows.filter((deal) => isDealLive({ active: deal.active, startsOn: deal.startsOn, endsOn: deal.endsOn }, today))
    .map(({ id, title, text, photoKey, startsOn, endsOn }) => ({
      id, title, text, photoUrl: photoKey === null ? null : variantUrl(new URL(context.req.url).origin, photoKey + "-480.webp", 480), startsOn, endsOn, endsToday: endsOn === today,
    }));
  return context.json(DealsResponseSchema.parse({ data: { items: activeDeals } }), 200, { "Cache-Control": "no-store" });
});

publicPremiumRoutes.get("/restaurants/:slug/testimonials", async (context) => {
  const access = await getRestaurant(context.env.DB, context.req.param("slug"), "testimonials");
  if (!access.ok) return apiError(access.code);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const items = await db.select({ authorName: testimonials.authorName, text: testimonials.text, rating: testimonials.rating })
    .from(testimonials).where(and(eq(testimonials.restaurantId, access.restaurant.id), eq(testimonials.visible, true))).orderBy(asc(testimonials.sort)).all();
  return context.json(TestimonialResponseSchema.parse({ data: { items } }), 200, { "Cache-Control": "no-store" });
});

publicPremiumRoutes.get("/restaurants/:slug/payment-details", async (context) => {
  const access = await getRestaurant(context.env.DB, context.req.param("slug"), "payment_details");
  if (!access.ok) return apiError(access.code);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const row = await db.select().from(paymentDetails).where(eq(paymentDetails.restaurantId, access.restaurant.id)).get();
  const result = {
    bankName: row?.bankName ?? null, accountTitle: row?.accountTitle ?? null, accountNumber: row?.accountNumber ?? null,
    iban: row?.iban ?? null, easypaisaNumber: row?.easypaisaNumber ?? null, jazzcashNumber: row?.jazzcashNumber ?? null,
    qrUrl: row?.qrKey === null || row?.qrKey === undefined ? null : variantUrl(new URL(context.req.url).origin, row.qrKey, 480),
  };
  return context.json(PaymentResponseSchema.parse({ data: result }), 200, { "Cache-Control": "no-store" });
});

async function getRestaurant(database: D1Database, slug: string, feature: FeatureKey) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug)) return { ok: false as const, code: "not_found" };
  const db = drizzle(database, { schema: phaseOneSchema });
  const row = await db.select({ restaurant: restaurants, account: accounts }).from(restaurants)
    .innerJoin(accounts, eq(restaurants.accountId, accounts.id)).where(and(eq(restaurants.slug, slug), sql`${restaurants.deletedAt} IS NULL`)).get();
  if (row === undefined) return { ok: false as const, code: "not_found" };
  const status = await accountBillingSnapshot(database, row.account);
  if (status.status === "blocked" || status.status === "paused_manual") return { ok: false as const, code: "page_not_live" };
  if (row.account.plan === "onetime") return { ok: false as const, code: "server_features_disabled" };
  const enabled = await loadEnabledAccountFeatures(database, row.account);
  if (!enabled.has(feature)) return { ok: false as const, code: "pack_required" };
  if (feature === "menu" && row.restaurant.menuMode !== "digital") return { ok: false as const, code: "pack_required" };
  return { ok: true as const, restaurant: row.restaurant };
}

function parseTags(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((tag): tag is string => typeof tag === "string");
  if (typeof value === "string") { try { return parseTags(JSON.parse(value) as unknown); } catch { return []; } }
  return [];
}

function variantUrl(baseUrl: string | undefined, key: string, width: 480 | 960): string {
  if (baseUrl === undefined) throw new Error("BASE_URL is not configured");
  const base = key.replace(/-\d+\.webp$/u, "");
  return new URL("/img/" + base.split("/").map(encodeURIComponent).join("/") + "-" + width + ".webp", baseUrl).toString();
}

async function body(request: Request): Promise<unknown> { try { return await request.clone().json(); } catch { return null; } }
function apiError(code: string): Response {
  const statuses: Record<string, number> = { invalid_request: 400, unauthorized: 401, turnstile_failed: 403, pack_required: 403, server_features_disabled: 403, page_not_live: 403, rate_limited: 429, not_found: 404 };
  const messages: Record<string, string> = {
    invalid_request: en.invalidRequest, unauthorized: en.unauthorized, turnstile_failed: en.turnstileFailed,
    pack_required: en.packRequired, server_features_disabled: en.serverFeaturesDisabled,
    page_not_live: en.pageNotLive, rate_limited: en.rateLimited, not_found: en.notFound,
  };
  return Response.json({ error: { code, message: messages[code] ?? en.serverError } }, { status: statuses[code] ?? 500 });
}

const MenuResponseSchema = z.object({ data: z.object({
  categories: z.array(z.object({ id: z.string(), nameEn: z.string(), nameRu: z.string(), sort: z.number() })),
  dishes: z.array(z.object({ id: z.string(), categoryId: z.string(), nameEn: z.string(), nameRu: z.string(), descriptionEn: z.string(), descriptionRu: z.string(), priceRs: z.number(), photoUrl480: z.string().nullable(), photoUrl960: z.string().nullable(), tags: z.array(z.string()), bestSeller: z.boolean(), available: z.boolean(), sort: z.number(), heartCount: z.number(), relatedDishIds: z.array(z.string()) })),
  mostLovedIds: z.array(z.string()),
}) });
const RestaurantSlugBody = z.strictObject({ restaurant_slug: z.string().trim().min(1).max(100), turnstile: z.string().max(2048).optional() });
const HeartBodySchema = z.strictObject({ turnstile: z.string().max(2048).optional() });
const HeartResponseSchema = z.object({ data: z.object({ hearted: z.boolean(), count: z.number() }) });
const DealsResponseSchema = z.object({ data: z.object({ items: z.array(z.object({ id: z.string(), title: z.string(), text: z.string(), photoUrl: z.string().nullable(), startsOn: z.string(), endsOn: z.string(), endsToday: z.boolean() })) }) });
const TestimonialResponseSchema = z.object({ data: z.object({ items: z.array(z.object({ authorName: z.string(), text: z.string(), rating: z.number().nullable() })) }) });
const PaymentResponseSchema = z.object({ data: z.object({ bankName: z.string().nullable(), accountTitle: z.string().nullable(), accountNumber: z.string().nullable(), iban: z.string().nullable(), easypaisaNumber: z.string().nullable(), jazzcashNumber: z.string().nullable(), qrUrl: z.string().nullable() }) });
