import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { completeBlocks, type AccountPacks } from "../../shared/blocks";
import { createUlid } from "../../shared/ids";
import { WebsitePatchSchema, extractCoordinates } from "../../shared/website";
import { themeContrast } from "../../shared/theme";
import { imageDimensionsMatch, validateImageBytes } from "../../shared/image-validation";
import { en } from "../../shared/i18n/en";
import { accounts, phaseOneSchema, picMenuImages, restaurants } from "../lib/schema";
import { createMediaStorage } from "../lib/storage";
import { publicGames } from "../../shared/game-access";
import { ADULT_GAME_KEYS } from "../../shared/constants";
import { bodyLimit } from "hono/body-limit";
import { IMAGE_KIND_MAX_BYTES, IMAGE_LIMITS } from "../../shared/constants";
import { nowTimestamp } from "../../shared/time";
import { invalidateRestaurantConfigCache } from "../public/config-cache";
import { loadEnabledAccountFeatures } from "./accounts/feature-repository";

type WebsiteEnvironment = { Bindings: Env; Variables: { actor: { id: string; accountId: string | null; role: string } } };
export const websiteRoutes = new Hono<WebsiteEnvironment>();

export function createWebsitePageRoutes(ownerScoped: boolean) {
const routes = new Hono<WebsiteEnvironment>();
routes.get("/restaurants/:id/page", async (context) => {
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const restaurant = await db.select().from(restaurants).where(ownerScoped ? and(eq(restaurants.id, context.req.param("id")), eq(restaurants.accountId, context.get("actor").accountId ?? "")) : eq(restaurants.id, context.req.param("id"))).get();
  if (restaurant === undefined) return apiError("not_found", 404);
  const account = await db.select().from(accounts).where(eq(accounts.id, restaurant.accountId)).get();
  if (account === undefined) return apiError("not_found", 404);
  const packs = asPacks(account);
  const features = await loadEnabledAccountFeatures(context.env.DB, account);
  const originalBlocks = completeBlocks(parseJson(restaurant.blocks));
  return context.json({ data: {
    id: restaurant.id,
    name: restaurant.name,
    tagline: restaurant.tagline,
    welcome_message: restaurant.welcomeMessage,
    address: restaurant.address,
    lat: restaurant.lat,
    lng: restaurant.lng,
    google_map_location: restaurant.lat === null || restaurant.lng === null ? null : `${restaurant.lat},${restaurant.lng}`,
    radius_m: restaurant.radiusM,
    logo_key: restaurant.logoKey,
    cover_key: restaurant.coverKey,
    cover_position: parseCoverPosition(restaurant.coverPosition),
    cover_zoom: restaurant.coverZoom,
    theme: parseJson(restaurant.theme) ?? { background: "#0E1A2B", button: "#D99A2B", accent: "#F0B54A" },
    default_language: restaurant.defaultLanguage,
    google_review_url: restaurant.googleReviewUrl,
    social: parseJson(restaurant.social) ?? [],
    contact: parseJson(restaurant.contact) ?? {},
    wifi_name: restaurant.wifiName,
    wifi_password: restaurant.wifiPassword,
    hours: parseJson(restaurant.hours),
    feedback_channel: restaurant.feedbackChannel,
    feedback_target: restaurant.feedbackTarget,
    blocks: originalBlocks,
    block_available: Object.fromEntries(originalBlocks.map(({ key }) => [key, features.has(key)])),
    games_enabled: publicGames(packs, parseJson(restaurant.gamesEnabled), true)
      .filter((key) => (ADULT_GAME_KEYS as readonly string[]).includes(key)),
  } });
});

routes.patch("/restaurants/:id/page", async (context) => {
  const parsed = WebsitePatchSchema.safeParse(await jsonBody(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const input = parsed.data;
  const contrast = input.theme ? themeContrast(input.theme) : null;
  if (contrast && !contrast.canSave) return apiError("theme_contrast_low", 400);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const id = context.req.param("id");
  const restaurant = await db.select().from(restaurants).where(ownerScoped ? and(eq(restaurants.id, id), eq(restaurants.accountId, context.get("actor").accountId ?? "")) : eq(restaurants.id, id)).get();
  if (!restaurant) return apiError("not_found", 404);
  const account = await db.select().from(accounts).where(eq(accounts.id, restaurant.accountId)).get();
  if (!account) return apiError("not_found", 404);
  const update: Partial<typeof restaurants.$inferInsert> = {};
  if (input.name !== undefined) update.name = input.name;
  if (input.tagline !== undefined) update.tagline = nullIfEmpty(input.tagline);
  if (input.welcome_message !== undefined) update.welcomeMessage = nullIfEmpty(input.welcome_message);
  if (input.address !== undefined) update.address = nullIfEmpty(input.address);
  if (input.theme !== undefined) update.theme = JSON.stringify(input.theme);
  if (input.default_language !== undefined) update.defaultLanguage = input.default_language;
  if (input.google_review_url !== undefined) update.googleReviewUrl = input.google_review_url;
  if (input.social !== undefined) update.social = JSON.stringify(input.social);
  if (input.contact !== undefined) update.contact = JSON.stringify({ ...input.contact,
    ...(input.contact.phone === undefined ? {} : { phone: normalizePhone(input.contact.phone) }),
    ...(input.contact.whatsapp === undefined ? {} : { whatsapp: normalizePhone(input.contact.whatsapp) }) });
  if (input.hours !== undefined) update.hours = JSON.stringify(input.hours);
  if (input.google_map_location !== undefined) {
    const location = extractCoordinates(input.google_map_location);
    if (input.google_map_location !== null && !location) return apiError("invalid_location", 400);
    update.lat = location?.lat ?? null; update.lng = location?.lng ?? null;
  }
  if (input.radius_m !== undefined) update.radiusM = input.radius_m;
  if (input.cover_position !== undefined) update.coverPosition = JSON.stringify(input.cover_position);
  if (input.cover_zoom !== undefined) update.coverZoom = input.cover_zoom;
  if (input.wifi_name !== undefined) update.wifiName = nullIfEmpty(input.wifi_name);
  if (input.wifi_password !== undefined) update.wifiPassword = nullIfEmpty(input.wifi_password);
  if (input.feedback_channel !== undefined) update.feedbackChannel = input.feedback_channel;
  if (input.feedback_target !== undefined) update.feedbackTarget = nullIfEmpty(input.feedback_target);
  if (input.blocks !== undefined) {
    const features = await loadEnabledAccountFeatures(context.env.DB, account);
    update.blocks = JSON.stringify(completeBlocks(input.blocks).map((block) => ({ ...block, enabled: block.enabled && features.has(block.key) })));
  }
  if (Object.keys(update).length) {
    await db.batch([
      db.update(restaurants).set(update).where(eq(restaurants.id, id)),
      db.insert(phaseOneSchema.auditLog).values({ id: createUlid(), actorId: context.get("actor").id, action: "restaurant.page.update", entity: id, details: JSON.stringify({ fields: Object.keys(input) }), createdAt: new Date(nowTimestamp()) }),
    ]);
    await invalidateRestaurantConfigCache(context.env.DB, context.env.BASE_URL, id);
  }
  return context.json({ data: { saved: true, warning: contrast?.warning ?? false } });
});

return routes;
}

websiteRoutes.route("/", createWebsitePageRoutes(false));

websiteRoutes.post("/uploads", bodyLimit({ maxSize: IMAGE_LIMITS.multipartBytes, onError: () => apiError("image_compressed_too_large", 413) }), async (context) => {
  const form = await context.req.raw.formData().catch(() => null);
  if (form === null) return apiError("invalid_request", 400);
  if (form.get("kind") === "logo" || form.get("kind") === "cover") {
    const branding = z.strictObject({ restaurant_id: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/u), kind: z.enum(["logo", "cover"]), image: z.instanceof(File) }).safeParse(Object.fromEntries(form));
    if (!branding.success) return apiError("invalid_request", 400);
    const { restaurant_id: id, kind, image } = branding.data;
    if (image.size > IMAGE_KIND_MAX_BYTES[kind]) return apiError("image_compressed_too_large", 413);
    const bytes = new Uint8Array(await image.arrayBuffer());
    const validated = validateImageBytes(bytes, image.type);
    if (!validated.ok || validated.mediaType !== "image/webp") return apiError("invalid_image", 400);
    const sizeOk = kind === "logo"
      ? imageDimensionsMatch(bytes, { minWidth: 500, minHeight: 500, maxWidth: 512, maxHeight: 512 })
      : imageDimensionsMatch(bytes, { minWidth: 1600, minHeight: 600, maxWidth: 1600, maxHeight: 4000 });
    if (!sizeOk) return apiError("image_dimensions_invalid", 400);
    const db = drizzle(context.env.DB, { schema: phaseOneSchema });
    const restaurant = await db.select().from(restaurants).where(eq(restaurants.id, id)).get();
    if (!restaurant) return apiError("not_found", 404);
    const storage = createMediaStorage(context.env);
    const now = nowTimestamp();
    const key = `restaurants/${id}/${kind}-${now}-${createUlid(now)}.webp`;
    const previous = kind === "logo" ? restaurant.logoKey : restaurant.coverKey;
    await storage.put(key, bytes, { contentType: "image/webp" });
    try {
      await db.update(restaurants).set(kind === "logo" ? { logoKey: key } : { coverKey: key }).where(eq(restaurants.id, id)).run();
    } catch (error) { await storage.delete(key); throw error; }
    await invalidateRestaurantConfigCache(context.env.DB, context.env.BASE_URL, id);
    if (previous) {
      const oldKeys = /\/(logo|cover)\//u.test(previous) ? variantKeys(previous, kind === "logo" ? [480, 960] : [960, 1440]) : [previous];
      await Promise.all(oldKeys.map((old) => storage.delete(old)));
    }
    return context.json({ data: { kind, key } }, 201);
  }
  const parsed = z.strictObject({
    restaurant_id: z.string().min(1),
    kind: z.enum(["logo", "cover", "dish", "deal", "pic_menu", "payment_qr"]),
    w480: z.instanceof(File).optional(), w960: z.instanceof(File).optional(), w1440: z.instanceof(File).optional(),
  }).safeParse({ restaurant_id: form.get("restaurant_id"), kind: form.get("kind"), w480: form.get("w480") ?? undefined, w960: form.get("w960") ?? undefined, w1440: form.get("w1440") ?? undefined });
  if (!parsed.success) return apiError("invalid_request", 400);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const restaurant = await db.select({ id: restaurants.id }).from(restaurants).where(eq(restaurants.id, parsed.data.restaurant_id)).get();
  if (restaurant === undefined) return apiError("not_found", 404);
  const expected = parsed.data.kind === "cover" ? ["w960", "w1440"] as const : ["w480", "w960"] as const;
  const files = expected.map((field) => ({ field, file: parsed.data[field] }));
  if (files.some(({ file }) => file === undefined) || (parsed.data.kind !== "cover" && parsed.data.w1440 !== undefined) || (parsed.data.kind === "cover" && parsed.data.w480 !== undefined)) return apiError("invalid_request", 400);
  if (files.some(({ file }) => file !== undefined && file.size > 3 * 1024 * 1024)) return apiError("invalid_image", 400);

  const storage = createMediaStorage(context.env);
  const prefix = `restaurants/${restaurant.id}/${parsed.data.kind}`;
  const oldKeys: string[] = [];
  if (parsed.data.kind === "cover" || parsed.data.kind === "logo") {
    const row = await db.select({ logoKey: restaurants.logoKey, coverKey: restaurants.coverKey }).from(restaurants).where(eq(restaurants.id, restaurant.id)).get();
    const current = parsed.data.kind === "cover" ? row?.coverKey : row?.logoKey;
    if (current !== null && current !== undefined) oldKeys.push(...variantKeys(current, parsed.data.kind === "cover" ? [960, 1440] : [480, 960]));
  } else if (parsed.data.kind === "pic_menu") {
    const rows = await db.select().from(picMenuImages).where(eq(picMenuImages.restaurantId, restaurant.id)).all();
    if (rows.length >= 12) return apiError("image_limit_reached", 409);
  }

  const fileKey = createUlid();
  const keys: Partial<Record<"w480" | "w960" | "w1440", string>> = {};
  for (const { field, file } of files) {
    if (file === undefined) return apiError("invalid_request", 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const validated = validateImageBytes(bytes, file.type, 3 * 1024 * 1024);
    if (!validated.ok || validated.mediaType !== "image/webp") return apiError("invalid_image", 400);
    const width = Number(field.slice(1));
    if (!imageDimensionsMatch(bytes, { minWidth: width, minHeight: 1, maxWidth: width, maxHeight: 8000 })) return apiError("image_dimensions_invalid", 400);
    const key = `${prefix}/${fileKey}-${width}.webp`;
    await storage.put(key, bytes, { contentType: "image/webp" });
    keys[field] = key;
  }

  const actor = context.get("actor");
  const now = Date.now();
  if (parsed.data.kind === "cover" || parsed.data.kind === "logo") {
    const firstKey = parsed.data.kind === "cover" ? keys.w960 : keys.w480;
    if (firstKey === undefined) return apiError("invalid_request", 400);
    const column = parsed.data.kind === "cover" ? "cover_key" : "logo_key";
    await context.env.DB.batch([
      context.env.DB.prepare(`UPDATE restaurants SET ${column} = ? WHERE id = ?`).bind(firstKey, restaurant.id),
      context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(createUlid(now), actor.id, "restaurant.image.upload", restaurant.id, JSON.stringify({ kind: parsed.data.kind }), now),
    ]);
  } else if (parsed.data.kind === "pic_menu") {
    const key480 = keys.w480; const key960 = keys.w960;
    if (key480 === undefined || key960 === undefined) return apiError("invalid_request", 400);
    const order = await db.select({ sort: picMenuImages.sort }).from(picMenuImages).where(eq(picMenuImages.restaurantId, restaurant.id)).all();
    await context.env.DB.batch([
      context.env.DB.prepare("INSERT INTO pic_menu_images (id, restaurant_id, key_480, key_960, sort, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(createUlid(now), restaurant.id, key480, key960, order.length, now),
      context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(createUlid(now + 1), actor.id, "restaurant.image.upload", restaurant.id, JSON.stringify({ kind: parsed.data.kind }), now),
    ]);
  }
  if (oldKeys.length > 0) await Promise.all(oldKeys.map((key) => storage.delete(key)));
  await invalidateRestaurantConfigCache(context.env.DB, context.env.BASE_URL, restaurant.id);
  return context.json({ data: { kind: parsed.data.kind, keys } }, 201);
});

function asPacks(value: { packBasic: boolean; packPremium: boolean; packAdvanced: boolean }): AccountPacks {
  return { basic: value.packBasic, premium: value.packPremium, advanced: value.packAdvanced };
}

function normalizePhone(value: string | undefined): string | undefined {
  if (value === undefined || value.trim() === "") return value;
  const compact = value.replace(/[\s()-]/gu, "");
  if (/^03\d{9}$/u.test(compact)) return `+92${compact.slice(1)}`;
  if (/^\+923\d{9}$/u.test(compact)) return compact;
  return compact;
}

function parseJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value) as unknown; } catch { return null; }
}

function parseCoverPosition(value: unknown): { x: number; y: number } {
  const parsed = z.strictObject({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).safeParse(parseJson(value));
  return parsed.success ? parsed.data : { x: 0.5, y: 0.5 };
}

function variantKeys(key: string, widths: number[]): string[] {
  const base = key.replace(/-\d+\.webp$/u, "");
  return widths.map((width) => `${base}-${width}.webp`);
}

function nullIfEmpty(value: string | null): string | null {
  return value === null || value.trim() === "" ? null : value;
}

async function jsonBody(request: Request): Promise<unknown> {
  try { return await request.clone().json(); } catch { return null; }
}

function apiError(code: string, status: number): Response {
  const messages: Record<string, string> = {
    image_compressed_too_large: en.imageCompressedTooLarge,
    image_storage_unavailable: en.imageStorageUnavailable,
    invalid_request: en.invalidRequest,
    not_found: en.notFound,
    theme_contrast_low: "Choose colors with enough contrast before saving.",
    invalid_location: "Enter a valid Google Maps location.",
    invalid_image: "Choose a valid WebP image under 3 MB.",
    image_limit_reached: "This restaurant already has 12 menu images.",
    image_dimensions_invalid: en.imageDimensionsInvalid,
  };
  return Response.json({ error: { code, message: messages[code] ?? en.serverError } }, { status });
}
