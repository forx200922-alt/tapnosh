import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { type AccountPacks } from "../../shared/blocks";
import { createUlid } from "../../shared/ids";
import { DAY_HOURS_SCHEMA } from "../../shared/opening-hours-schema";
import { openingStatus } from "../../shared/opening-hours";
import { DEFAULT_RESTAURANT_THEME } from "../../shared/theme";
import { dayKey } from "../../shared/time";
import { accountBillingSnapshot } from "../admin/accounts/billing-repository";
import { loadEnabledAccountFeatures } from "../admin/accounts/feature-repository";
import { filterMenuModeBlocks, selectEntitledBlocks } from "../../shared/entitlements";
import { accounts, cards, cartoons, deals, dishes, phaseOneSchema, picMenuImages, restaurants, testimonials } from "../lib/schema";
import { deviceCookie, findDevice, issueOrResolveDevice } from "./device";
import { en } from "../../shared/i18n/en";
import { ur } from "../../shared/i18n/ur";
import { qrSvg } from "../admin/cards/qr";
import { isDealLive } from "../../shared/deals";
import { publicPremiumRoutes } from "./premium";
import { publicGames } from "../../shared/game-access";
import { ADULT_GAME_KEYS, CARTOON_ACTIVE_LIMIT, KIDS_GAME_KEYS } from "../../shared/constants";
import { publicDailyRoutes } from "./daily";
import { publicTriviaRoutes } from "./trivia";
import { verifyTurnstile } from "./turnstile";
import { publicSupportRoutes } from "./support";
import { publicFeedbackRoutes } from "./feedback";
import { getEdgeCache, publicConfigCacheKey } from "./config-cache";
import { CartoonPublicSchema } from "../../shared/cartoons";

type PublicEnvironment = { Bindings: Env };
export const publicRoutes = new Hono<PublicEnvironment>();
publicRoutes.route("/", publicSupportRoutes);
publicRoutes.route("/", publicFeedbackRoutes);

/** Return a same-origin preload link for a live diner page's cover image. */
export async function getDinerImagePreloadLink(slug: string, env: Env, requestOrigin?: string): Promise<string | null> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug)) return null;
  const db = drizzle(env.DB, { schema: phaseOneSchema });
  const row = await db.select({ coverKey: restaurants.coverKey, logoKey: restaurants.logoKey, deletedAt: restaurants.deletedAt, account: accounts })
    .from(restaurants).innerJoin(accounts, eq(restaurants.accountId, accounts.id)).where(eq(restaurants.slug, slug)).get();
  if (row === undefined) return null;
  const parsed = z.strictObject({
    coverKey: z.string().nullable(), logoKey: z.string().nullable(), deletedAt: z.date().nullable(),
  }).safeParse({ coverKey: row.coverKey, logoKey: row.logoKey, deletedAt: row.deletedAt });
  if (!parsed.success || parsed.data.deletedAt !== null || parsed.data.coverKey === null) return null;
  const billing = await accountBillingSnapshot(env.DB, row.account);
  if (!(billing.status === "trial" || billing.status === "active" || billing.status === "grace" || billing.status === "one_time")) return null;
  return [parsed.data.coverKey, parsed.data.logoKey]
    .filter((key): key is string => key !== null)
    .map((key) => {
      const imageUrl = new URL(storedImageUrl(env.BASE_URL || requestOrigin, key));
      return `<${imageUrl.pathname}${imageUrl.search}>; rel=preload; as=image; fetchpriority=high`;
    }).join(", ");
}
publicRoutes.route("/", publicPremiumRoutes);
publicRoutes.route("/", publicDailyRoutes);
publicRoutes.route("/", publicTriviaRoutes);

const DeviceBodySchema = z.strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{22}$/u).optional(), turnstile: z.string().min(1).max(2048) });
const HeartDeviceBodySchema = z.strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{22}$/u).optional() });
const PublicEventSchema = z.strictObject({
  restaurant_slug: z.string().trim().min(1).max(100),
  card_code: z.string().regex(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{8}$/u),
  type: z.enum(["tap", "page_open", "menu_open", "heart", "quiz_done", "deal_view", "spin", "riddle", "trivia_start", "game_play"]),
  meta: z.record(z.string(), z.unknown()).nullable().optional(),
  turnstile: z.string().min(1).max(2048),
}).superRefine((event, context) => {
  if (event.type === "game_play") {
    const meta = event.meta ?? {};
    const keys = Object.keys(meta);
    const games: readonly string[] = [...ADULT_GAME_KEYS, ...KIDS_GAME_KEYS];
    if (keys.length !== 1 || keys[0] !== "game" || typeof meta.game !== "string" || !games.includes(meta.game)) context.addIssue({ code: "custom", message: "invalid game event" });
  }
});

const ThemeSchema = z.strictObject({ background: z.string().regex(/^#[\da-f]{6}$/iu), button: z.string().regex(/^#[\da-f]{6}$/iu), accent: z.string().regex(/^#[\da-f]{6}$/iu) });
const SocialSchema = z.array(z.strictObject({ platform: z.enum(["instagram", "facebook", "tiktok", "whatsapp", "youtube", "website"]), url: z.string().url() })).max(6);
const ContactSchema = z.strictObject({ phone: z.string().optional(), whatsapp: z.string().optional(), email: z.string().email().optional(), map_url: z.string().url().optional() });
const CoverPositionSchema = z.strictObject({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });

publicRoutes.post("/device", async (context) => {
  const parsed = DeviceBodySchema.safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  if (!await verifyTurnstile(parsed.data.turnstile, context.req.header("cf-connecting-ip") ?? null, context.env.TURNSTILE_SECRET_KEY ?? "")) return apiError("turnstile_failed", 403);
  const device = await issueOrResolveDevice(context.req.raw, context.env.DB, parsed.data.token);
  context.header("Set-Cookie", deviceCookie(device.token));
  context.header("Cache-Control", "private, no-store");
  return context.json(DeviceResponseSchema.parse({ data: { token: device.token } }));
});

// Heart-only onboarding shares the anonymous device identity. Other protected
// writes continue to verify Turnstile independently.
publicRoutes.post("/heart-device", async (context) => {
  const parsed = HeartDeviceBodySchema.safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const device = await issueOrResolveDevice(context.req.raw, context.env.DB, parsed.data.token);
  context.header("Set-Cookie", deviceCookie(device.token));
  context.header("Cache-Control", "private, no-store");
  return context.json(DeviceResponseSchema.parse({ data: { token: device.token } }));
});

publicRoutes.get("/restaurants/:slug", async (context) => {
  // Images are served by this worker and must satisfy the page's same-origin CSP.
  const mediaBaseUrl = new URL(context.req.url).origin;
  const cache = getEdgeCache();
  const cacheKey = publicConfigCacheKey(context.req.url);
  if (cache !== null) {
    const cached = await cache.match(cacheKey);
    if (cached !== undefined) return cached;
  }
  const slug = context.req.param("slug");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug)) return apiError("not_found", 404);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const joined = await db.select({ restaurant: restaurants, account: accounts }).from(restaurants)
    .innerJoin(accounts, eq(restaurants.accountId, accounts.id)).where(eq(restaurants.slug, slug)).get();
  if (joined === undefined || joined.restaurant.deletedAt !== null) return apiError("not_found", 404);

  const { restaurant, account } = joined;
  const query = z.strictObject({
    t: z.coerce.number().int().min(1).max(9999).optional(),
    c: z.string().regex(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{8}$/u).optional(),
  }).safeParse(context.req.query());
  if (!query.success) return apiError("invalid_request", 400);
  let tableNumber: number | null = null;
  if (query.data.c !== undefined) {
    const card = await db.select({ id: cards.id, tableNumber: cards.tableNumber })
      .from(cards).where(and(eq(cards.code, query.data.c), eq(cards.restaurantId, restaurant.id), eq(cards.status, "active"))).get();
    if (card === undefined) return apiError("invalid_card", 404);
    tableNumber = card.tableNumber;
  }

  const billing = await accountBillingSnapshot(context.env.DB, account);
  const pageSettings = await loadPageSettings(context.env.DB);
  const computed = {
    pageLive: billing.status === "active" || billing.status === "trial" || billing.status === "grace" || billing.status === "one_time",
    status: billing.status === "trial" ? "trial" as const : billing.status === "grace" ? "unpaid" as const : "active" as const,
    serverFeaturesEnabled: account.plan !== "onetime",
  };
  context.header("Cache-Control", "public, max-age=0, s-maxage=60, must-revalidate");
  if (!computed.pageLive) {
    const reason = account.leaveReason !== null ? "service_ended" : billing.status === "blocked" ? "blocked" : "paused_manual";
    const response = context.json(PublicConfigResponseSchema.parse({ data: {
      status: "paused", reason, whatsappUrl: pageSettings.whatsappUrl, pausedPage: pageSettings.pausedPage, poweredBy: pageSettings.poweredBy,
      restaurant: { name: restaurant.name, logoUrl: restaurant.logoKey === null ? null : storedImageUrl(mediaBaseUrl, restaurant.logoKey) },
    } }));
    if (cache !== null) await cache.put(cacheKey, response.clone());
    return response;
  }

  const packs: AccountPacks = { basic: account.packBasic, premium: account.packPremium, advanced: account.packAdvanced };
  const enabledFeatures = await loadEnabledAccountFeatures(context.env.DB, account);
  const today = dayKey(new Date());
  const dealRows = await db.select({ active: deals.active, startsOn: deals.startsOn, endsOn: deals.endsOn }).from(deals)
    .where(and(eq(deals.restaurantId, restaurant.id), eq(deals.active, true))).all();
  const hasActiveDeals = dealRows.some((deal) => isDealLive({ active: deal.active, startsOn: deal.startsOn, endsOn: deal.endsOn }, today));
  const visibleTestimonial = await db.select({ id: testimonials.id }).from(testimonials)
    .where(and(eq(testimonials.restaurantId, restaurant.id), eq(testimonials.visible, true))).limit(1).get();
  const blocks = filterMenuModeBlocks(selectEntitledBlocks(parseJsonValue(restaurant.blocks), enabledFeatures, hasActiveDeals), restaurant.menuMode)
    .filter((block) => block.key !== "testimonials" || visibleTestimonial !== undefined);
  const allowed = new Set(blocks.map((block) => block.key));
  const themeValue = ThemeSchema.safeParse(parseJsonValue(restaurant.theme));
  const socialValue = SocialSchema.safeParse(parseJsonValue(restaurant.social));
  const contactValue = ContactSchema.safeParse(parseJsonValue(restaurant.contact));
  const hoursValue = DAY_HOURS_SCHEMA.safeParse(parseJsonValue(restaurant.hours));
  const picMenu = allowed.has("pic_menu")
    ? await db.select().from(picMenuImages).where(eq(picMenuImages.restaurantId, restaurant.id)).orderBy(asc(picMenuImages.sort)).all()
    : [];
  const gamePhotoRows = allowed.has("kids_corner") || allowed.has("games")
    ? await db.select({ photo: dishes.photoKey480 }).from(dishes).where(and(eq(dishes.restaurantId, restaurant.id), eq(dishes.available, true), isNotNull(dishes.photoKey480))).orderBy(asc(dishes.sort)).limit(6).all()
    : [];
  const gamePhotos = gamePhotoRows.flatMap((item) => item.photo === null ? [] : [storedImageUrl(mediaBaseUrl, item.photo)]).slice(0, 6);
  const feedback = allowed.has("feedback") ? { enabled: true as const } : null;
  const mapUrl = publicMapUrl(restaurant.name, restaurant.address, contactValue.success ? contactValue.data.map_url : undefined);
  const safeContact = contactValue.success ? { ...contactValue.data, map_url: mapUrl } : { map_url: mapUrl };
  const response = PublicConfigResponseSchema.parse({
    data: {
      poweredBy: pageSettings.poweredBy,
      status: computed.status,
      serverFeatures: computed.serverFeaturesEnabled,
      turnstileSiteKey: context.env.TURNSTILE_SITE_KEY ?? "",
      restaurant: {
        slug: restaurant.slug,
        name: restaurant.name,
        tagline: restaurant.tagline,
        welcomeMessage: restaurant.welcomeMessage,
        address: restaurant.address,
        logoUrl: restaurant.logoKey === null ? null : imageVariantUrl(mediaBaseUrl, restaurant.logoKey, 480),
        coverUrl: restaurant.coverKey === null ? null : imageVariantUrl(mediaBaseUrl, restaurant.coverKey, 960),
        coverUrl2x: restaurant.coverKey === null ? null : imageVariantUrl(mediaBaseUrl, restaurant.coverKey, 1440),
        coverPosition: CoverPositionSchema.safeParse(parseJsonValue(restaurant.coverPosition)).success
          ? CoverPositionSchema.parse(parseJsonValue(restaurant.coverPosition))
          : { x: 0.5, y: 0.5 },
        coverZoom: restaurant.coverZoom,
        theme: themeValue.success ? themeValue.data : DEFAULT_RESTAURANT_THEME,
        defaultLanguage: restaurant.defaultLanguage,
        googleReviewUrl: allowed.has("google_review") ? restaurant.googleReviewUrl : null,
        social: socialValue.success ? socialValue.data : [],
        contact: safeContact,
        hours: hoursValue.success ? hoursValue.data : null,
        openStatus: hoursValue.success ? openingStatus(hoursValue.data, new Date()) : null,
        blocks,
        menuMode: restaurant.menuMode,
        wifi: allowed.has("wifi") && restaurant.wifiName !== null ? { name: restaurant.wifiName, password: restaurant.wifiPassword } : null,
        picMenu: picMenu.map((image) => ({
          id: image.id,
          url480: storedImageUrl(mediaBaseUrl, image.key480),
          url960: storedImageUrl(mediaBaseUrl, image.key960),
          sort: image.sort,
        })),
        feedback,
        gamesEnabled: publicGames(packs, parseJsonValue(restaurant.gamesEnabled), allowed.has("games"), allowed.has("kids_corner")),
        truthDareSpicyEnabled: restaurant.truthDareSpicyEnabled,
        gamePhotos,
        puzzlePhoto: restaurant.coverKey === null ? (gamePhotos[0] ?? null) : imageVariantUrl(mediaBaseUrl, restaurant.coverKey, 960),
        hasActiveDeals,
        tableNumber,
      },
    },
  });
  const result = context.json(response);
  if (cache !== null) await cache.put(cacheKey, result.clone());
  return result;
});

publicRoutes.get("/restaurants/:slug/cartoons", async (context) => {
  const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u).max(100).safeParse(context.req.param("slug"));
  if (!slug.success || Object.keys(context.req.query()).length !== 0) return apiError("not_found", 404);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const joined = await db.select({ restaurant: restaurants, account: accounts }).from(restaurants)
    .innerJoin(accounts, eq(restaurants.accountId, accounts.id)).where(and(eq(restaurants.slug, slug.data), isNull(restaurants.deletedAt))).get();
  if (!joined) return apiError("not_found", 404);
  const billing = await accountBillingSnapshot(context.env.DB, joined.account);
  if (!["active", "trial", "grace", "one_time"].includes(billing.status)) return apiError("not_found", 404);
  const features = await loadEnabledAccountFeatures(context.env.DB, joined.account);
  if (!selectEntitledBlocks(parseJsonValue(joined.restaurant.blocks), features).some(({ key }) => key === "kids_corner")) return apiError("not_found", 404);
  const rows = await db.select({ youtube_id: cartoons.youtubeId, title: cartoons.title }).from(cartoons)
    .where(and(eq(cartoons.isActive, true), eq(cartoons.status, "ok")))
    .orderBy(asc(cartoons.sortOrder), asc(cartoons.id)).limit(CARTOON_ACTIVE_LIMIT).all();
  return context.json({ data: z.array(CartoonPublicSchema).parse(rows) }, 200, { "Cache-Control": "no-store" });
});

publicRoutes.get("/restaurants/:slug/wifi.svg", async (context) => {
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const row = await db.select({ restaurant: restaurants, account: accounts }).from(restaurants)
    .innerJoin(accounts, eq(restaurants.accountId, accounts.id)).where(and(eq(restaurants.slug, context.req.param("slug")), isNull(restaurants.deletedAt))).get();
  if (row === undefined || row.restaurant.wifiName === null || !(await loadEnabledAccountFeatures(context.env.DB, row.account)).has("wifi")) return apiError("not_found", 404);
  const wifiPayload = `WIFI:T:WPA;S:${escapeWifi(row.restaurant.wifiName)};P:${escapeWifi(row.restaurant.wifiPassword ?? "")};;`;
  return new Response(qrSvg(wifiPayload), { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
});

publicRoutes.post("/events", async (context) => {
  const parsed = PublicEventSchema.safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  if (!await verifyTurnstile(parsed.data.turnstile, context.req.header("cf-connecting-ip") ?? null, context.env.TURNSTILE_SECRET_KEY ?? "")) return apiError("turnstile_failed", 403);
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return apiError("unauthorized", 401);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const joined = await db.select({ restaurant: restaurants, card: cards, account: accounts }).from(restaurants)
    .innerJoin(cards, eq(cards.restaurantId, restaurants.id))
    .innerJoin(accounts, eq(accounts.id, restaurants.accountId))
    .where(and(eq(restaurants.slug, parsed.data.restaurant_slug), eq(cards.code, parsed.data.card_code), eq(cards.status, "active"), isNull(restaurants.deletedAt))).get();
  if (joined === undefined) return apiError("invalid_card", 404);
  if (parsed.data.type === "game_play") {
    const packs: AccountPacks = { basic: joined.account.packBasic, premium: joined.account.packPremium, advanced: joined.account.packAdvanced };
    const enabledFeatures = await loadEnabledAccountFeatures(context.env.DB, joined.account);
    const blocks = selectEntitledBlocks(parseJsonValue(joined.restaurant.blocks), enabledFeatures);
    const allowedGames = publicGames(packs, parseJsonValue(joined.restaurant.gamesEnabled), blocks.some((block) => block.key === "games"), blocks.some((block) => block.key === "kids_corner"));
    const gameName = parsed.data.meta?.game;
    if (typeof gameName !== "string" || !allowedGames.includes(gameName)) return apiError("pack_required", 403);
  }

  const now = Date.now();
  const recentCount = await context.env.DB.prepare("SELECT COUNT(*) AS event_count FROM events WHERE device_id = ? AND created_at >= ?")
    .bind(device.id, now - 60_000).first<{ event_count: number }>();
  if ((recentCount?.event_count ?? 0) >= 60) return apiError("rate_limited", 429);
  if (parsed.data.type === "page_open") {
    const recent = await context.env.DB.prepare("SELECT id FROM events WHERE device_id = ? AND type = 'page_open' AND created_at >= ? LIMIT 1")
      .bind(device.id, now - 30 * 60_000).first<{ id: string }>();
    if (recent !== null) return context.json({ data: { recorded: false } });
  }

  await context.env.DB.prepare("INSERT INTO events (id, restaurant_id, card_id, device_id, type, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(createUlid(now), joined.restaurant.id, joined.card.id, device.id, parsed.data.type, parsed.data.type === "game_play" ? JSON.stringify(parsed.data.meta) : null, now).run();
  return context.json({ data: { recorded: true } }, 201);
});

export async function recordTap(env: Env, code: string): Promise<{ location: string; cookie: string | null } | null> {
  if (!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{8}$/u.test(code)) return null;
  const db = drizzle(env.DB, { schema: phaseOneSchema });
  const row = await db.select({ card: cards, restaurant: restaurants }).from(cards)
    .innerJoin(restaurants, eq(cards.restaurantId, restaurants.id)).where(and(eq(cards.code, code), eq(cards.status, "active"), isNull(restaurants.deletedAt))).get();
  if (row === undefined || row.restaurant.deletedAt !== null) return null;
  const location = new URL(`/r/${row.restaurant.slug}`, env.BASE_URL);
  location.searchParams.set("t", String(row.card.tableNumber));
  location.searchParams.set("c", row.card.code);
  return { location: location.toString(), cookie: null };
}

const DeviceResponseSchema = z.object({ data: z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{22}$/u) }) });
const PausedPageSettingsSchema = z.strictObject({ title_en: z.string().min(1).max(100), title_ru: z.string().min(1).max(100), message_en: z.string().min(1).max(500), message_ru: z.string().min(1).max(500) });
async function loadPageSettings(database: D1Database) {
  const rows = await database.prepare("SELECT key,value FROM settings WHERE key IN ('support_whatsapp','paused_page','powered_by_footer')").all<{ key: string; value: string }>();
  const values = new Map((rows.results ?? []).map(({ key, value }) => [key, value]));
  const pausedPage = PausedPageSettingsSchema.safeParse(parseJsonValue(values.get("paused_page"))).data ?? {
    title_en: en.pausedServiceTitle, title_ru: ur.pausedServiceTitle, message_en: en.pausedServicePayMessage, message_ru: ur.pausedServicePayMessage,
  };
  const number = z.string().safeParse(parseJsonValue(values.get("support_whatsapp"))).data?.replace(/\D/gu, "") ?? "";
  const poweredBy = z.string().trim().min(1).max(100).safeParse(parseJsonValue(values.get("powered_by_footer"))).data ?? en.poweredBy;
  return { pausedPage, poweredBy, whatsappUrl: /^\d{10,15}$/u.test(number) ? `https://wa.me/${number}` : null };
}
const PublicConfigResponseSchema = z.object({
  data: z.union([
    z.strictObject({ status: z.literal("paused"), reason: z.enum(["blocked", "paused_manual", "service_ended"]), whatsappUrl: z.string().url().nullable(), pausedPage: z.object({ title_en: z.string(), title_ru: z.string(), message_en: z.string(), message_ru: z.string() }), poweredBy: z.string(), restaurant: z.object({ name: z.string(), logoUrl: z.string().url().nullable() }) }),
    z.strictObject({
      status: z.enum(["trial", "active", "unpaid"]),
      poweredBy: z.string(),
      serverFeatures: z.boolean(),
      turnstileSiteKey: z.string(),
      restaurant: z.object({
        slug: z.string(), name: z.string(), tagline: z.string().nullable(), welcomeMessage: z.string().nullable(), address: z.string().nullable(),
        logoUrl: z.string().url().nullable(), coverUrl: z.string().url().nullable(), coverUrl2x: z.string().url().nullable(),
        coverPosition: CoverPositionSchema, coverZoom: z.number().min(1).max(3), theme: ThemeSchema,
        defaultLanguage: z.enum(["en", "ru"]), googleReviewUrl: z.string().nullable(), social: SocialSchema, contact: z.record(z.string(), z.unknown()),
        hours: DAY_HOURS_SCHEMA.nullable(), openStatus: z.union([z.object({ open: z.literal(true), closesAt: z.string() }), z.object({ open: z.literal(false), opensAt: z.string(), opensInDays: z.number().int().min(0).max(7) })]).nullable(),
        blocks: z.array(z.object({ key: z.string(), enabled: z.boolean() })),
        menuMode: z.enum(["picture", "digital"]),
        wifi: z.object({ name: z.string(), password: z.string().nullable() }).nullable(),
        picMenu: z.array(z.object({ id: z.string(), url480: z.string().url(), url960: z.string().url(), sort: z.number() })),
        feedback: z.object({ enabled: z.literal(true) }).nullable(),
        gamesEnabled: z.array(z.enum([...ADULT_GAME_KEYS, ...KIDS_GAME_KEYS])), truthDareSpicyEnabled: z.boolean(), hasActiveDeals: z.boolean(), tableNumber: z.number().nullable(),
        gamePhotos: z.array(z.string().url()).max(6), puzzlePhoto: z.string().url().nullable(),
      }),
    }),
  ]),
});

function imageVariantUrl(baseUrl: string | undefined, key: string, width: 480 | 960 | 1440): string {
  if (baseUrl === undefined) throw new Error("BASE_URL is not configured");
  if (/\/(?:logo|cover)-/u.test(key)) return storedImageUrl(baseUrl, key);
  const variantBase = key.replace(/-\d+\.webp$/u, "");
  return new URL(`/img/${variantBase.split("/").map(encodeURIComponent).join("/")}-${width}.webp`, baseUrl).toString();
}

function storedImageUrl(baseUrl: string | undefined, key: string): string {
  if (baseUrl === undefined) throw new Error("BASE_URL is not configured");
  return new URL(`/img/${key.split("/").map(encodeURIComponent).join("/")}`, baseUrl).toString();
}

function publicMapUrl(name: string, address: string | null, candidate: string | undefined): string {
  if (candidate !== undefined && !containsCoordinates(candidate)) return candidate;
  const query = [name, address].filter((value): value is string => value !== null && value.length > 0).join(" ");
  const url = new URL("https://www.google.com/maps/search/");
  url.searchParams.set("api", "1");
  url.searchParams.set("query", query);
  return url.toString();
}

function containsCoordinates(value: string): boolean {
  let decoded = value;
  try { decoded = decodeURIComponent(value); } catch { /* Keep the original for the coordinate check. */ }
  return /(?:-?\d{1,3}\.\d{3,})\s*,\s*-?\d{1,3}\.\d{3,}/u.test(decoded);
}

function escapeWifi(value: string): string {
  return value.replace(/[\\;,:"]/gu, (character) => `\\${character}`);
}

function parseJsonValue(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value) as unknown; } catch { return null; }
}

async function parseJson(request: Request): Promise<unknown> {
  try { return await request.clone().json(); } catch { return null; }
}

function apiError(code: string, status: number): Response {
  const messages: Record<string, string> = {
    invalid_request: en.invalidRequest,
    not_found: en.notFound,
    invalid_card: en.notFound,
    unauthorized: en.unauthorized,
    rate_limited: en.tooManyAttempts,
  };
  return Response.json({ error: { code, message: messages[code] ?? en.serverError } }, { status });
}
