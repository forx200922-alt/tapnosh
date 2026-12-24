import { and, asc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { DAY_HOURS_SCHEMA } from "../../shared/opening-hours-schema";
import { exceedsLiveDealLimit } from "../../shared/deals";
import { dayKey } from "../../shared/time";
import { PIC_MENU_IMAGE_LIMIT } from "../../shared/constants";
import { createUlid } from "../../shared/ids";
import { en } from "../../shared/i18n/en";
import { deals, paymentDetails, phaseOneSchema, picMenuImages, testimonials } from "../lib/schema";
import { createMediaStorage, type Storage } from "../lib/storage";
import { getPanelRestaurantAccess, isRestaurantKeyOwned } from "./access";
import type { PanelEnvironment } from "./routes";

export const panelContentRoutes = new Hono<PanelEnvironment>();

panelContentRoutes.get("/:restaurantId/essentials", async (context) => {
  const access = await getAccess(context);
  if (access instanceof Response) return access;
  return context.json({ data: {
    hours: parseJson(access.restaurant.hours),
    wifiName: access.features.has("wifi") ? access.restaurant.wifiName : null,
    wifiPassword: access.features.has("wifi") ? access.restaurant.wifiPassword : null,
    wifiLocked: !access.features.has("wifi"),
  } });
});

panelContentRoutes.put("/:restaurantId/essentials", async (context) => {
  const access = await getAccess(context);
  if (access instanceof Response) return access;
  const parsed = EssentialsSchema.safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const hasWifiUpdate = parsed.data.wifiName !== undefined || parsed.data.wifiPassword !== undefined;
  if (hasWifiUpdate && !access.features.has("wifi")) return apiError("pack_required", 403);
  const statements = [context.env.DB.prepare("UPDATE restaurants SET hours = ? WHERE id = ?").bind(JSON.stringify(parsed.data.hours), access.restaurant.id)];
  if (hasWifiUpdate) statements.push(context.env.DB.prepare("UPDATE restaurants SET wifi_name = ?, wifi_password = ? WHERE id = ?")
    .bind(parsed.data.wifiName ?? access.restaurant.wifiName, parsed.data.wifiPassword ?? access.restaurant.wifiPassword, access.restaurant.id));
  await context.env.DB.batch(statements);
  return context.json({ data: { saved: true } });
});

panelContentRoutes.get("/:restaurantId/pic-menu", async (context) => {
  const access = await getAccess(context, "pic_menu");
  if (access instanceof Response) return access;
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const items = await db.select().from(picMenuImages).where(eq(picMenuImages.restaurantId, access.restaurant.id)).orderBy(asc(picMenuImages.sort)).all();
  return context.json({ data: { items } });
});

panelContentRoutes.post("/:restaurantId/pic-menu", async (context) => {
  const access = await getAccess(context, "pic_menu");
  if (access instanceof Response) return access;
  const parsed = PicMenuInputSchema.safeParse(await body(context.req.raw));
  if (!parsed.success || !isRestaurantKeyOwned(parsed.data?.key480 ?? "", access.restaurant.id, "pic_menu", 480) || !isRestaurantKeyOwned(parsed.data?.key960 ?? "", access.restaurant.id, "pic_menu", 960)) return apiError("invalid_image", 400);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const current = await db.select({ sort: picMenuImages.sort }).from(picMenuImages).where(eq(picMenuImages.restaurantId, access.restaurant.id)).orderBy(asc(picMenuImages.sort)).all();
  if (current.length >= PIC_MENU_IMAGE_LIMIT) return apiError("image_limit_reached", 409);
  const now = Date.now(); const id = createUlid(now);
  await db.insert(picMenuImages).values({ id, restaurantId: access.restaurant.id, key480: parsed.data.key480, key960: parsed.data.key960, sort: current.length, createdAt: new Date(now) }).run();
  return context.json({ data: { id } }, 201);
});

panelContentRoutes.delete("/:restaurantId/pic-menu/:imageId", async (context) => {
  const access = await getAccess(context, "pic_menu");
  if (access instanceof Response) return access;
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const image = await db.select().from(picMenuImages).where(and(eq(picMenuImages.id, context.req.param("imageId")), eq(picMenuImages.restaurantId, access.restaurant.id))).get();
  if (image === undefined) return apiError("not_found", 404);
  await db.delete(picMenuImages).where(and(eq(picMenuImages.id, image.id), eq(picMenuImages.restaurantId, access.restaurant.id))).run();
  const storage = createMediaStorage(context.env);
  await Promise.all([storage.delete(image.key480), storage.delete(image.key960)]);
  return context.json({ data: { deleted: true } });
});

panelContentRoutes.post("/:restaurantId/pic-menu/reorder", async (context) => {
  const access = await getAccess(context, "pic_menu");
  if (access instanceof Response) return access;
  const parsed = ReorderSchema.safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const rows = await db.select({ id: picMenuImages.id }).from(picMenuImages).where(eq(picMenuImages.restaurantId, access.restaurant.id)).all();
  if (!sameIds(rows.map(({ id }) => id), parsed.data.ids)) return apiError("invalid_request", 400);
  const statements = parsed.data.ids.map((id, sort) => context.env.DB.prepare("UPDATE pic_menu_images SET sort = ? WHERE id = ? AND restaurant_id = ?").bind(sort, id, access.restaurant.id));
  if (statements.length) await context.env.DB.batch(statements);
  return context.json({ data: { saved: true } });
});

panelContentRoutes.get("/:restaurantId/payment-details", async (context) => {
  const access = await getAccess(context, "payment_details");
  if (access instanceof Response) return access;
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const row = await db.select().from(paymentDetails).where(eq(paymentDetails.restaurantId, access.restaurant.id)).get();
  return context.json({ data: { ...(row ?? emptyPaymentDetails(access.restaurant.id)), lastChangedAt: row?.updatedAt ?? null } });
});

panelContentRoutes.put("/:restaurantId/payment-details", async (context) => {
  const access = await getAccess(context, "payment_details");
  if (access instanceof Response) return access;
  const parsed = PaymentDetailsSchema.safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  if (parsed.data.qrKey !== null && !isRestaurantKeyOwned(parsed.data.qrKey, access.restaurant.id, "payment_qr", 480)) return apiError("invalid_image", 400);
  const now = Date.now();
  const value = parsed.data;
  await context.env.DB.prepare(`INSERT INTO payment_details (restaurant_id, bank_name, account_title, account_number, iban, easypaisa_number, jazzcash_number, qr_key, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(restaurant_id) DO UPDATE SET bank_name = excluded.bank_name, account_title = excluded.account_title,
    account_number = excluded.account_number, iban = excluded.iban, easypaisa_number = excluded.easypaisa_number, jazzcash_number = excluded.jazzcash_number, qr_key = excluded.qr_key, updated_at = excluded.updated_at`)
    .bind(access.restaurant.id, value.bankName, value.accountTitle, value.accountNumber, value.iban?.toUpperCase() ?? null, normalizePhone(value.easypaisaNumber), normalizePhone(value.jazzcashNumber), value.qrKey, now, now).run();
  return context.json({ data: { saved: true, lastChangedAt: new Date(now) } });
});

panelContentRoutes.get("/:restaurantId/testimonials", async (context) => {
  const access = await getAccess(context, "testimonials");
  if (access instanceof Response) return access;
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const items = await db.select().from(testimonials).where(eq(testimonials.restaurantId, access.restaurant.id)).orderBy(asc(testimonials.sort)).all();
  return context.json({ data: { items } });
});

panelContentRoutes.post("/:restaurantId/testimonials", async (context) => {
  const access = await getAccess(context, "testimonials");
  if (access instanceof Response) return access;
  const parsed = TestimonialInputSchema.safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const count = await db.select({ count: sql<number>`count(*)` }).from(testimonials).where(eq(testimonials.restaurantId, access.restaurant.id)).get();
  if (Number(count?.count ?? 0) >= 30) return apiError("testimonial_limit_reached", 409);
  const now = Date.now(); const id = createUlid(now);
  await db.insert(testimonials).values({ id, restaurantId: access.restaurant.id, ...parsed.data, sort: Number(count?.count ?? 0), createdAt: new Date(now), updatedAt: new Date(now) }).run();
  return context.json({ data: { id } }, 201);
});

panelContentRoutes.put("/:restaurantId/testimonials/:testimonialId", async (context) => {
  const access = await getAccess(context, "testimonials");
  if (access instanceof Response) return access;
  const parsed = TestimonialInputSchema.safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const result = await db.update(testimonials).set({ ...parsed.data, updatedAt: new Date() })
    .where(and(eq(testimonials.id, context.req.param("testimonialId")), eq(testimonials.restaurantId, access.restaurant.id))).run();
  if (!result.meta.changes) return apiError("not_found", 404);
  return context.json({ data: { saved: true } });
});

panelContentRoutes.delete("/:restaurantId/testimonials/:testimonialId", async (context) => {
  const access = await getAccess(context, "testimonials");
  if (access instanceof Response) return access;
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const result = await db.delete(testimonials).where(and(eq(testimonials.id, context.req.param("testimonialId")), eq(testimonials.restaurantId, access.restaurant.id))).run();
  if (!result.meta.changes) return apiError("not_found", 404);
  return context.json({ data: { deleted: true } });
});

panelContentRoutes.get("/:restaurantId/deals", async (context) => {
  const access = await getAccess(context, "deals");
  if (access instanceof Response) return access;
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const items = await db.select().from(deals).where(eq(deals.restaurantId, access.restaurant.id)).orderBy(asc(deals.startsOn), asc(deals.title)).all();
  return context.json({ data: { today: dayKey(new Date()), items } });
});

panelContentRoutes.post("/:restaurantId/deals", async (context) => {
  const access = await getAccess(context, "deals");
  if (access instanceof Response) return access;
  const parsed = DealInputSchema.safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  if (!validDealPhoto(parsed.data.photoKey, access.restaurant.id)) return apiError("invalid_image", 400);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  if (await overDealLimit(context.env.DB, access.restaurant.id, parsed.data)) return apiError("deal_limit_reached", 409);
  const now = Date.now(); const id = createUlid(now);
  await db.insert(deals).values({ id, restaurantId: access.restaurant.id, ...parsed.data, createdAt: new Date(now), updatedAt: new Date(now) }).run();
  return context.json({ data: { id } }, 201);
});

panelContentRoutes.put("/:restaurantId/deals/:dealId", async (context) => {
  const access = await getAccess(context, "deals");
  if (access instanceof Response) return access;
  const parsed = DealInputSchema.safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  if (!validDealPhoto(parsed.data.photoKey, access.restaurant.id)) return apiError("invalid_image", 400);
  if (await overDealLimit(context.env.DB, access.restaurant.id, parsed.data, context.req.param("dealId"))) return apiError("deal_limit_reached", 409);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const old = await db.select({ photoKey: deals.photoKey }).from(deals).where(and(eq(deals.id, context.req.param("dealId")), eq(deals.restaurantId, access.restaurant.id))).get();
  if (old === undefined) return apiError("not_found", 404);
  const result = await db.update(deals).set({ ...parsed.data, updatedAt: new Date() }).where(and(eq(deals.id, context.req.param("dealId")), eq(deals.restaurantId, access.restaurant.id))).run();
  if (!result.meta.changes) return apiError("not_found", 404);
  if (old.photoKey !== null && old.photoKey !== parsed.data.photoKey) await deleteDealPhoto(createMediaStorage(context.env), old.photoKey);
  return context.json({ data: { saved: true } });
});

panelContentRoutes.patch("/:restaurantId/deals/:dealId/active", async (context) => {
  const access = await getAccess(context, "deals");
  if (access instanceof Response) return access;
  const parsed = z.strictObject({ active: z.boolean() }).safeParse(await body(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const deal = await db.select().from(deals).where(and(eq(deals.id, context.req.param("dealId")), eq(deals.restaurantId, access.restaurant.id))).get();
  if (deal === undefined) return apiError("not_found", 404);
  if (parsed.data.active && await overDealLimit(context.env.DB, access.restaurant.id, { ...deal, active: true }, deal.id)) return apiError("deal_limit_reached", 409);
  await db.update(deals).set({ active: parsed.data.active, updatedAt: new Date() }).where(and(eq(deals.id, deal.id), eq(deals.restaurantId, access.restaurant.id))).run();
  return context.json({ data: { active: parsed.data.active } });
});

panelContentRoutes.delete("/:restaurantId/deals/:dealId", async (context) => {
  const access = await getAccess(context, "deals");
  if (access instanceof Response) return access;
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const deal = await db.select().from(deals).where(and(eq(deals.id, context.req.param("dealId")), eq(deals.restaurantId, access.restaurant.id))).get();
  if (deal === undefined) return apiError("not_found", 404);
  await db.delete(deals).where(and(eq(deals.id, deal.id), eq(deals.restaurantId, access.restaurant.id))).run();
  if (deal.photoKey !== null) await deleteDealPhoto(createMediaStorage(context.env), deal.photoKey);
  return context.json({ data: { deleted: true } });
});

async function getAccess(context: Context<PanelEnvironment>, pack?: "pic_menu" | "payment_details" | "testimonials" | "deals") {
  const restaurantId = context.req.param("restaurantId");
  if (restaurantId === undefined) return apiError("not_found", 404);
  const access = await getPanelRestaurantAccess(context.env.DB, restaurantId, context.get("actor").accountId, pack);
  if (access.ok) return access;
  return apiError(access.code, access.code === "not_found" ? 404 : 403);
}

async function overDealLimit(database: D1Database, restaurantId: string, candidate: z.infer<typeof DealInputSchema>, excludeId?: string): Promise<boolean> {
  if (!candidate.active) return false;
  const db = drizzle(database, { schema: phaseOneSchema });
  const rows = await db.select({ startsOn: deals.startsOn, endsOn: deals.endsOn }).from(deals)
    .where(and(eq(deals.restaurantId, restaurantId), eq(deals.active, true), excludeId === undefined ? sql`1 = 1` : sql`${deals.id} <> ${excludeId}`)).all();
  return exceedsLiveDealLimit(rows, { startsOn: candidate.startsOn, endsOn: candidate.endsOn }, 10);
}

function validDealPhoto(key: string | null, restaurantId: string): boolean {
  return key === null || (key.startsWith(`restaurants/${restaurantId}/deal/`) && /^restaurants\/[A-Za-z0-9]+\/deal\/[A-Za-z0-9-]+$/u.test(key));
}

async function deleteDealPhoto(storage: Storage, baseKey: string): Promise<void> {
  await Promise.all([480, 960].map((width) => storage.delete(`${baseKey}-${width}.webp`)));
}

function emptyPaymentDetails(restaurantId: string) {
  return { restaurantId, bankName: null, accountTitle: null, accountNumber: null, iban: null, easypaisaNumber: null, jazzcashNumber: null, qrKey: null, createdAt: null, updatedAt: null };
}

function normalizePhone(value: string | null): string | null {
  if (value === null || value.trim() === "") return null;
  const compact = value.replace(/[\s()-]/gu, "");
  return /^03\d{9}$/u.test(compact) ? `+92${compact.slice(1)}` : compact;
}

function parseJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value) as unknown; } catch { return null; }
}

function sameIds(existing: string[], requested: string[]): boolean {
  return existing.length === requested.length && new Set(existing).size === existing.length && existing.every((id) => requested.includes(id));
}

async function body(request: Request): Promise<unknown> { try { return await request.clone().json(); } catch { return null; } }
function apiError(code: string, status: number): Response {
  const messages: Record<string, string> = { invalid_request: en.invalidRequest, not_found: en.notFound, pack_required: en.packRequired, server_features_disabled: en.serverFeaturesDisabled, invalid_image: en.invalidImage, image_limit_reached: en.imageLimitReached, testimonial_limit_reached: en.testimonialLimitReached, deal_limit_reached: en.dealLimitReached };
  return Response.json({ error: { code, message: messages[code] ?? en.serverError } }, { status });
}

const EssentialsSchema = z.strictObject({ hours: DAY_HOURS_SCHEMA, wifiName: z.string().trim().max(32).nullable().optional(), wifiPassword: z.string().max(63).nullable().optional() });
const PicMenuInputSchema = z.strictObject({ key480: z.string().max(300), key960: z.string().max(300) });
const ReorderSchema = z.strictObject({ ids: z.array(z.string().min(1)).max(12) });
const PaymentDetailsSchema = z.strictObject({
  bankName: z.string().trim().max(80).nullable(), accountTitle: z.string().trim().max(100).nullable(), accountNumber: z.string().trim().max(64).nullable(),
  iban: z.string().trim().regex(/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/iu).nullable(), easypaisaNumber: z.string().trim().max(32).nullable(),
  jazzcashNumber: z.string().trim().max(32).nullable(), qrKey: z.string().max(300).nullable(),
});
const TestimonialInputSchema = z.strictObject({ authorName: z.string().trim().min(1).max(80), text: z.string().trim().min(1).max(280), rating: z.number().int().min(1).max(5).nullable(), visible: z.boolean() });
const DealInputSchema = z.strictObject({
  title: z.string().trim().min(1).max(80), text: z.string().trim().min(1).max(280), photoKey: z.string().max(300).nullable(),
  startsOn: z.iso.date(), endsOn: z.iso.date(), active: z.boolean(),
}).refine((value) => value.startsOn <= value.endsOn);
