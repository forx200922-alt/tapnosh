import { and, asc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { DISH_TAGS } from "../../shared/constants";
import { createUlid } from "../../shared/ids";
import { en } from "../../shared/i18n/en";
import { dishes, menuCategories, phaseOneSchema } from "../lib/schema";
import { getPanelRestaurantAccess, isRestaurantKeyOwned } from "./access";
import type { PanelEnvironment } from "./routes";

export const panelMenuRoutes = new Hono<PanelEnvironment>();

panelMenuRoutes.get("/:restaurantId/menu", async (context) => {
  const access = await getAccess(context, "premium");
  if (access instanceof Response) return access;
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const categories = await db.select().from(menuCategories).where(eq(menuCategories.restaurantId, access.restaurant.id)).orderBy(asc(menuCategories.sort)).all();
  const itemRows = await db.select().from(dishes).where(eq(dishes.restaurantId, access.restaurant.id)).orderBy(asc(dishes.sort)).all();
  const response = MenuResponseSchema.parse({ data: {
    categories: categories.map(({ id, nameEn, nameRu, sort }) => ({ id, nameEn, nameRu, sort })),
    dishes: itemRows.map((item) => ({ ...item, tags: parseTags(item.tags) })),
  } });
  return context.json(response);
});

panelMenuRoutes.post("/:restaurantId/categories", async (context) => {
  const access = await getAccess(context, "premium");
  if (access instanceof Response) return access;
  const parsed = CategoryInputSchema.safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const existing = await db.select({ sort: menuCategories.sort }).from(menuCategories).where(eq(menuCategories.restaurantId, access.restaurant.id)).orderBy(asc(menuCategories.sort)).all();
  const now = Date.now();
  const id = createUlid(now);
  await db.insert(menuCategories).values({ id, restaurantId: access.restaurant.id, ...parsed.data, sort: existing.length, createdAt: new Date(now), updatedAt: new Date(now) }).run();
  const result = await db.select().from(menuCategories).where(eq(menuCategories.id, id)).get();
  return context.json(CategoryResponseSchema.parse({ data: result }), 201);
});

panelMenuRoutes.put("/:restaurantId/categories/:categoryId", async (context) => {
  const access = await getAccess(context, "premium");
  if (access instanceof Response) return access;
  const parsed = CategoryInputSchema.safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const categoryId = context.req.param("categoryId");
  const result = await db.update(menuCategories).set({ ...parsed.data, updatedAt: new Date() })
    .where(and(eq(menuCategories.id, categoryId), eq(menuCategories.restaurantId, access.restaurant.id))).run();
  if (result.meta.changes === 0) return apiError("not_found", 404);
  return context.json({ data: { id: categoryId, ...parsed.data } });
});

panelMenuRoutes.post("/:restaurantId/categories/reorder", async (context) => {
  const access = await getAccess(context, "premium");
  if (access instanceof Response) return access;
  const parsed = ReorderSchema.safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const rows = await db.select({ id: menuCategories.id }).from(menuCategories).where(eq(menuCategories.restaurantId, access.restaurant.id)).all();
  if (!sameIds(rows.map(({ id }) => id), parsed.data.ids)) return apiError("invalid_request", 400);
  const statements = parsed.data.ids.map((id, sort) => context.env.DB.prepare("UPDATE menu_categories SET sort = ?, updated_at = ? WHERE id = ? AND restaurant_id = ?").bind(sort, Date.now(), id, access.restaurant.id));
  if (statements.length > 0) await context.env.DB.batch(statements);
  return context.json({ data: { saved: true } });
});

panelMenuRoutes.delete("/:restaurantId/categories/:categoryId", async (context) => {
  const access = await getAccess(context, "premium");
  if (access instanceof Response) return access;
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const categoryId = context.req.param("categoryId");
  const category = await db.select({ id: menuCategories.id }).from(menuCategories)
    .where(and(eq(menuCategories.id, categoryId), eq(menuCategories.restaurantId, access.restaurant.id))).get();
  if (category === undefined) return apiError("not_found", 404);
  const dish = await db.select({ id: dishes.id }).from(dishes).where(and(eq(dishes.categoryId, categoryId), eq(dishes.restaurantId, access.restaurant.id))).get();
  if (dish !== undefined) return apiError("category_has_dishes", 409);
  await db.delete(menuCategories).where(and(eq(menuCategories.id, categoryId), eq(menuCategories.restaurantId, access.restaurant.id))).run();
  return context.json({ data: { deleted: true } });
});

panelMenuRoutes.post("/:restaurantId/dishes", async (context) => {
  const access = await getAccess(context, "premium");
  if (access instanceof Response) return access;
  const parsed = DishInputSchema.safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  if (!await categoryBelongs(context.env.DB, parsed.data.categoryId, access.restaurant.id)) return apiError("invalid_category", 400);
  const count = await db.select({ count: sql<number>`count(*)` }).from(dishes).where(eq(dishes.restaurantId, access.restaurant.id)).get();
  if (Number(count?.count ?? 0) >= 300) return apiError("dish_limit_reached", 409);
  if (!photoKeysBelong(parsed.data, access.restaurant.id)) return apiError("invalid_image", 400);
  const now = Date.now();
  const categoryItems = await db.select({ sort: dishes.sort }).from(dishes)
    .where(and(eq(dishes.restaurantId, access.restaurant.id), eq(dishes.categoryId, parsed.data.categoryId))).orderBy(asc(dishes.sort)).all();
  const id = createUlid(now);
  await db.insert(dishes).values({ id, restaurantId: access.restaurant.id, ...parsed.data, tags: JSON.stringify(parsed.data.tags), sort: categoryItems.length, createdAt: new Date(now), updatedAt: new Date(now) }).run();
  return context.json({ data: { id } }, 201);
});

panelMenuRoutes.put("/:restaurantId/dishes/:dishId", async (context) => {
  const access = await getAccess(context, "premium");
  if (access instanceof Response) return access;
  const parsed = DishInputSchema.safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  if (!await categoryBelongs(context.env.DB, parsed.data.categoryId, access.restaurant.id)) return apiError("invalid_category", 400);
  if (!photoKeysBelong(parsed.data, access.restaurant.id)) return apiError("invalid_image", 400);
  const result = await db.update(dishes).set({ ...parsed.data, tags: JSON.stringify(parsed.data.tags), updatedAt: new Date() })
    .where(and(eq(dishes.id, context.req.param("dishId")), eq(dishes.restaurantId, access.restaurant.id))).run();
  if (result.meta.changes === 0) return apiError("not_found", 404);
  return context.json({ data: { saved: true } });
});

panelMenuRoutes.delete("/:restaurantId/dishes/:dishId", async (context) => {
  const access = await getAccess(context, "premium");
  if (access instanceof Response) return access;
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const result = await db.delete(dishes).where(and(eq(dishes.id, context.req.param("dishId")), eq(dishes.restaurantId, access.restaurant.id))).run();
  if (result.meta.changes === 0) return apiError("not_found", 404);
  return context.json({ data: { deleted: true } });
});

panelMenuRoutes.post("/:restaurantId/dishes/reorder", async (context) => {
  const access = await getAccess(context, "premium");
  if (access instanceof Response) return access;
  const parsed = DishReorderSchema.safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const rows = await db.select({ id: dishes.id }).from(dishes)
    .where(and(eq(dishes.restaurantId, access.restaurant.id), eq(dishes.categoryId, parsed.data.categoryId))).all();
  if (!sameIds(rows.map(({ id }) => id), parsed.data.ids)) return apiError("invalid_request", 400);
  const statements = parsed.data.ids.map((id, sort) => context.env.DB.prepare("UPDATE dishes SET sort = ?, updated_at = ? WHERE id = ? AND restaurant_id = ? AND category_id = ?").bind(sort, Date.now(), id, access.restaurant.id, parsed.data.categoryId));
  if (statements.length > 0) await context.env.DB.batch(statements);
  return context.json({ data: { saved: true } });
});

panelMenuRoutes.patch("/:restaurantId/dishes/:dishId/availability", async (context) => updateDishFlag(context, "available"));
panelMenuRoutes.patch("/:restaurantId/dishes/:dishId/best-seller", async (context) => updateDishFlag(context, "bestSeller"));

async function updateDishFlag(context: Parameters<typeof getAccess>[0], field: "available" | "bestSeller"): Promise<Response> {
  const access = await getAccess(context, "premium");
  if (access instanceof Response) return access;
  const dishId = context.req.param("dishId");
  if (dishId === undefined) return apiError("not_found", 404);
  const parsed = z.strictObject({ value: z.boolean() }).safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const result = await db.update(dishes).set({ [field]: parsed.data.value, updatedAt: new Date() })
    .where(and(eq(dishes.id, dishId), eq(dishes.restaurantId, access.restaurant.id))).run();
  if (result.meta.changes === 0) return apiError("not_found", 404);
  return context.json({ data: { saved: true, value: parsed.data.value } });
}

async function getAccess(context: Context<PanelEnvironment>, pack: "premium") {
  const restaurantId = context.req.param("restaurantId");
  if (restaurantId === undefined) return apiError("not_found", 404);
  const access = await getPanelRestaurantAccess(context.env.DB, restaurantId, context.get("actor").accountId, pack);
  if (access.ok) return access;
  const status = access.code === "not_found" ? 404 : 403;
  const messages: Record<string, string> = { not_found: en.notFound, pack_required: en.packRequired, server_features_disabled: en.serverFeaturesDisabled };
  return Response.json({ error: { code: access.code, message: messages[access.code] ?? en.serverError } }, { status });
}

async function categoryBelongs(database: D1Database, categoryId: string, restaurantId: string): Promise<boolean> {
  const db = drizzle(database, { schema: phaseOneSchema });
  const row = await db.select({ id: menuCategories.id }).from(menuCategories).where(and(eq(menuCategories.id, categoryId), eq(menuCategories.restaurantId, restaurantId))).get();
  return row !== undefined;
}

function photoKeysBelong(value: z.infer<typeof DishInputSchema>, restaurantId: string): boolean {
  return (value.photoKey480 === null || isRestaurantKeyOwned(value.photoKey480, restaurantId, "dish", 480))
    && (value.photoKey960 === null || isRestaurantKeyOwned(value.photoKey960, restaurantId, "dish", 960));
}

function parseTags(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((tag): tag is string => typeof tag === "string" && DISH_TAGS.includes(tag as (typeof DISH_TAGS)[number]));
  if (typeof value === "string") { try { return parseTags(JSON.parse(value) as unknown); } catch { return []; } }
  return [];
}

function sameIds(existing: string[], requested: string[]): boolean {
  return existing.length === requested.length && new Set(existing).size === existing.length && existing.every((id) => requested.includes(id));
}

async function body(request: Request): Promise<unknown> { try { return await request.clone().json(); } catch { return null; } }
function apiError(code: string, status: number): Response {
  const messages: Record<string, string> = { invalid_request: en.invalidRequest, not_found: en.notFound, invalid_category: en.invalidCategory, category_has_dishes: en.categoryHasDishes, dish_limit_reached: en.dishLimitReached, invalid_image: en.invalidImage, pack_required: en.packRequired, server_features_disabled: en.serverFeaturesDisabled };
  return Response.json({ error: { code, message: messages[code] ?? en.serverError } }, { status });
}

const CategoryInputSchema = z.strictObject({ nameEn: z.string().trim().min(1).max(60), nameRu: z.string().trim().max(60) });
const DishInputSchema = z.strictObject({
  categoryId: z.string().min(1),
  nameEn: z.string().trim().min(1).max(60), nameRu: z.string().trim().max(60),
  descriptionEn: z.string().trim().max(200), descriptionRu: z.string().trim().max(200),
  priceRs: z.number().int().min(1).max(100000),
  photoKey480: z.string().max(300).nullable(), photoKey960: z.string().max(300).nullable(),
  tags: z.array(z.enum(DISH_TAGS)).max(6), bestSeller: z.boolean(), available: z.boolean(),
});
const ReorderSchema = z.strictObject({ ids: z.array(z.string().min(1)).max(300) });
const DishReorderSchema = z.strictObject({ categoryId: z.string().min(1), ids: z.array(z.string().min(1)).max(300) });
const CategoryResponseSchema = z.object({ data: z.object({ id: z.string(), restaurantId: z.string(), nameEn: z.string(), nameRu: z.string(), sort: z.number(), createdAt: z.date(), updatedAt: z.date() }) });
const MenuResponseSchema = z.object({ data: z.object({
  categories: z.array(z.object({ id: z.string(), nameEn: z.string(), nameRu: z.string(), sort: z.number() })),
  dishes: z.array(z.object({ id: z.string(), restaurantId: z.string(), categoryId: z.string(), nameEn: z.string(), nameRu: z.string(), descriptionEn: z.string(), descriptionRu: z.string(), priceRs: z.number(), photoKey480: z.string().nullable(), photoKey960: z.string().nullable(), tags: z.array(z.string()), bestSeller: z.boolean(), available: z.boolean(), sort: z.number(), createdAt: z.date(), updatedAt: z.date() })),
}) });
