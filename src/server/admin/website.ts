import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { blockAllowedByPacks, completeBlocks, type AccountPacks } from "../../shared/blocks";
import { createUlid } from "../../shared/ids";
import { WebsiteUpdateSchema, extractCoordinates } from "../../shared/website";
import { themeContrast } from "../../shared/theme";
import { validateImageBytes } from "../../shared/image-validation";
import { en } from "../../shared/i18n/en";
import { accounts, phaseOneSchema, picMenuImages, restaurants } from "../lib/schema";
import { createMediaStorage } from "../lib/storage";
import type { AdminActor } from "./authentication";
import { publicGames } from "../../shared/game-access";

type WebsiteEnvironment = { Bindings: Env; Variables: { actor: AdminActor } };
export const websiteRoutes = new Hono<WebsiteEnvironment>();

websiteRoutes.get("/restaurants/:id/page", async (context) => {
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const restaurant = await db.select().from(restaurants).where(eq(restaurants.id, context.req.param("id"))).get();
  if (restaurant === undefined) return apiError("not_found", 404);
  const account = await db.select({ packBasic: accounts.packBasic, packPremium: accounts.packPremium, packAdvanced: accounts.packAdvanced })
    .from(accounts).where(eq(accounts.id, restaurant.accountId)).get();
  if (account === undefined) return apiError("not_found", 404);
  const packs = asPacks(account);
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
    block_available: Object.fromEntries(originalBlocks.map(({ key }) => [key, blockAllowedByPacks(key, packs)])),
    games_enabled: publicGames(packs, parseJson(restaurant.gamesEnabled), true)
      .filter((key) => ["snake", "sky-shooter", "block-drop", "truth-dare"].includes(key)),
  } });
});

websiteRoutes.put("/restaurants/:id/page", async (context) => {
  const raw = await jsonBody(context.req.raw);
  const parsed = WebsiteUpdateSchema.safeParse(raw);
  if (!parsed.success) return apiError("invalid_request", 400);
  const contrast = themeContrast(parsed.data.theme);
  if (!contrast.canSave) return apiError("theme_contrast_low", 400);
  const mapLocation = extractCoordinates(parsed.data.google_map_location);
  if (parsed.data.google_map_location !== null && mapLocation === null) return apiError("invalid_location", 400);
  const reviewUrl = parsed.data.google_review_url;
  if (reviewUrl !== null) {
    let url: URL;
    try { url = new URL(reviewUrl); } catch { return apiError("invalid_request", 400); }
    if (url.protocol !== "https:" || (!/(^|\.)google\.com$/iu.test(url.hostname) && !/^g\.page$/iu.test(url.hostname))) return apiError("invalid_request", 400);
  }

  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const restaurantId = context.req.param("id");
  const restaurant = await db.select({ id: restaurants.id, accountId: restaurants.accountId }).from(restaurants).where(eq(restaurants.id, restaurantId)).get();
  if (restaurant === undefined) return apiError("not_found", 404);
  const account = await db.select().from(accounts).where(eq(accounts.id, restaurant.accountId)).get();
  if (account === undefined) return apiError("not_found", 404);
  const packs: AccountPacks = { basic: account.packBasic, premium: account.packPremium, advanced: account.packAdvanced };
  const safeBlocks = parsed.data.blocks.filter(({ key }) => blockAllowedByPacks(key, packs));
  const normalizedPhone = normalizePhone(parsed.data.contact.phone);
  const normalizedWhatsapp = normalizePhone(parsed.data.contact.whatsapp);
  const contact = {
    ...parsed.data.contact,
    ...(normalizedPhone === undefined ? {} : { phone: normalizedPhone }),
    ...(normalizedWhatsapp === undefined ? {} : { whatsapp: normalizedWhatsapp }),
  };
  const actor = context.get("actor");
  const now = Date.now();
  await context.env.DB.batch([
    context.env.DB.prepare(`UPDATE restaurants SET name = ?, tagline = ?, welcome_message = ?, address = ?, lat = ?, lng = ?, radius_m = ?, cover_position = ?, theme = ?, default_language = ?, google_review_url = ?, social = ?, contact = ?, hours = ?, wifi_name = ?, wifi_password = ?, feedback_channel = ?, feedback_target = ?, blocks = ? WHERE id = ?`)
      .bind(parsed.data.name, nullIfEmpty(parsed.data.tagline), nullIfEmpty(parsed.data.welcome_message), nullIfEmpty(parsed.data.address), mapLocation?.lat ?? null, mapLocation?.lng ?? null,
        parsed.data.radius_m, JSON.stringify(parsed.data.cover_position), JSON.stringify(parsed.data.theme), parsed.data.default_language, reviewUrl,
        JSON.stringify(parsed.data.social), JSON.stringify(contact), JSON.stringify(parsed.data.hours), nullIfEmpty(parsed.data.wifi_name), nullIfEmpty(parsed.data.wifi_password),
        parsed.data.feedback_channel, nullIfEmpty(parsed.data.feedback_target), JSON.stringify(safeBlocks), restaurantId),
    context.env.DB.prepare("INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(createUlid(now), actor.id, "restaurant.page.update", restaurantId, JSON.stringify({ changed: true, blocks: safeBlocks.length }), now),
  ]);
  return context.json({ data: { saved: true, blocks: safeBlocks, warning: contrast.warning } });
});

websiteRoutes.post("/uploads", async (context) => {
  const form = await context.req.raw.formData().catch(() => null);
  if (form === null) return apiError("invalid_request", 400);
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
    const width = field.slice(1);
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
    invalid_request: en.invalidRequest,
    not_found: en.notFound,
    theme_contrast_low: "Choose colors with enough contrast before saving.",
    invalid_location: "Enter a valid Google Maps location.",
    invalid_image: "Choose a valid WebP image under 3 MB.",
    image_limit_reached: "This restaurant already has 12 menu images.",
  };
  return Response.json({ error: { code, message: messages[code] ?? en.serverError } }, { status });
}
