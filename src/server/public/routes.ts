import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { filterBlocks, normaliseBlocks, type AccountPacks } from "../../shared/blocks";
import { createUlid } from "../../shared/ids";
import { DAY_HOURS_SCHEMA } from "../../shared/opening-hours-schema";
import { openingStatus } from "../../shared/opening-hours";
import { DEFAULT_RESTAURANT_THEME } from "../../shared/theme";
import { dayKey } from "../../shared/time";
import { computeStatus } from "../admin/accounts/status";
import { accounts, cards, deals, dishes, payments, phaseOneSchema, picMenuImages, restaurants, testimonials } from "../lib/schema";
import { deviceCookie, findDevice, issueOrResolveDevice } from "./device";
import { en } from "../../shared/i18n/en";
import { qrSvg } from "../admin/cards/qr";
import { isDealLive } from "../../shared/deals";
import { publicPremiumRoutes } from "./premium";
import { publicGames } from "../../shared/game-access";
import { ADULT_GAME_KEYS, KIDS_GAME_KEYS } from "../../shared/constants";
import { publicDailyRoutes } from "./daily";
import { publicTriviaRoutes } from "./trivia";

type PublicEnvironment = { Bindings: Env };
export const publicRoutes = new Hono<PublicEnvironment>();
publicRoutes.route("/", publicPremiumRoutes);
publicRoutes.route("/", publicDailyRoutes);
publicRoutes.route("/", publicTriviaRoutes);

const DeviceBodySchema = z.strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{22}$/u).optional() });
const PublicEventSchema = z.strictObject({
  restaurant_slug: z.string().trim().min(1).max(100),
  card_code: z.string().regex(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{8}$/u),
  type: z.enum(["tap", "page_open", "menu_open", "heart", "quiz_done", "deal_view", "spin", "riddle", "trivia_start", "game_play"]),
  meta: z.record(z.string(), z.unknown()).nullable().optional(),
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
  const device = await issueOrResolveDevice(context.req.raw, context.env.DB, parsed.data.token);
  context.header("Set-Cookie", deviceCookie(device.token));
  context.header("Cache-Control", "private, no-store");
  return context.json(DeviceResponseSchema.parse({ data: { token: device.token } }));
});

publicRoutes.get("/restaurants/:slug", async (context) => {
  const slug = context.req.param("slug");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug)) return apiError("not_found", 404);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const joined = await db.select({ restaurant: restaurants, account: accounts }).from(restaurants)
    .innerJoin(accounts, eq(restaurants.accountId, accounts.id)).where(eq(restaurants.slug, slug)).get();
  if (joined === undefined) return apiError("not_found", 404);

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

  const onetime = account.plan === "onetime"
    ? await db.select({ id: payments.id }).from(payments).where(and(eq(payments.accountId, account.id), eq(payments.kind, "onetime"), isNull(payments.voidedAt))).get()
    : undefined;
  const computed = computeStatus({
    plan: account.plan,
    status: account.status,
    trialEndsAt: account.trialEndsAt,
    paidUntil: account.paidUntil,
    graceDays: account.graceDays,
    leaveReason: account.leaveReason,
  }, dayKey(new Date()), onetime !== undefined);
  context.header("Cache-Control", "public, max-age=60");
  if (!computed.pageLive) return context.json(PublicConfigResponseSchema.parse({ data: { status: "paused" } }));

  const packs: AccountPacks = { basic: account.packBasic, premium: account.packPremium, advanced: account.packAdvanced };
  const today = dayKey(new Date());
  const dealRows = await db.select({ active: deals.active, startsOn: deals.startsOn, endsOn: deals.endsOn }).from(deals)
    .where(and(eq(deals.restaurantId, restaurant.id), eq(deals.active, true))).all();
  const hasActiveDeals = dealRows.some((deal) => isDealLive({ active: deal.active, startsOn: deal.startsOn, endsOn: deal.endsOn }, today));
  const visibleTestimonial = await db.select({ id: testimonials.id }).from(testimonials)
    .where(and(eq(testimonials.restaurantId, restaurant.id), eq(testimonials.visible, true))).limit(1).get();
  const blocks = filterBlocks(normaliseBlocks(parseJsonValue(restaurant.blocks)), packs, hasActiveDeals)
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
  const gamePhotos = gamePhotoRows.flatMap((item) => item.photo === null ? [] : [storedImageUrl(context.env.BASE_URL, item.photo)]).slice(0, 6);
  const feedback = allowed.has("feedback") && restaurant.feedbackChannel !== null && restaurant.feedbackTarget !== null
    ? { channel: restaurant.feedbackChannel, target: restaurant.feedbackTarget }
    : null;
  const mapUrl = publicMapUrl(restaurant.name, restaurant.address, contactValue.success ? contactValue.data.map_url : undefined);
  const safeContact = contactValue.success ? { ...contactValue.data, map_url: mapUrl } : { map_url: mapUrl };
  const response = PublicConfigResponseSchema.parse({
    data: {
      status: computed.status,
      serverFeatures: computed.serverFeaturesEnabled,
      turnstileSiteKey: context.env.TURNSTILE_SITE_KEY ?? "",
      restaurant: {
        slug: restaurant.slug,
        name: restaurant.name,
        tagline: restaurant.tagline,
        welcomeMessage: restaurant.welcomeMessage,
        address: restaurant.address,
        logoUrl: restaurant.logoKey === null ? null : imageVariantUrl(context.env.BASE_URL, restaurant.logoKey, 480),
        coverUrl: restaurant.coverKey === null ? null : imageVariantUrl(context.env.BASE_URL, restaurant.coverKey, 960),
        coverUrl2x: restaurant.coverKey === null ? null : imageVariantUrl(context.env.BASE_URL, restaurant.coverKey, 1440),
        coverPosition: CoverPositionSchema.safeParse(parseJsonValue(restaurant.coverPosition)).success
          ? CoverPositionSchema.parse(parseJsonValue(restaurant.coverPosition))
          : { x: 0.5, y: 0.5 },
        theme: themeValue.success ? themeValue.data : DEFAULT_RESTAURANT_THEME,
        defaultLanguage: restaurant.defaultLanguage,
        googleReviewUrl: allowed.has("google_review") ? restaurant.googleReviewUrl : null,
        social: socialValue.success ? socialValue.data : [],
        contact: safeContact,
        hours: hoursValue.success ? hoursValue.data : null,
        openStatus: hoursValue.success ? openingStatus(hoursValue.data, new Date()) : null,
        blocks,
        wifi: allowed.has("wifi") && restaurant.wifiName !== null ? { name: restaurant.wifiName, password: restaurant.wifiPassword } : null,
        picMenu: picMenu.map((image) => ({
          id: image.id,
          url480: storedImageUrl(context.env.BASE_URL, image.key480),
          url960: storedImageUrl(context.env.BASE_URL, image.key960),
          sort: image.sort,
        })),
        feedback,
        gamesEnabled: publicGames(packs, parseJsonValue(restaurant.gamesEnabled), allowed.has("games"), allowed.has("kids_corner")),
        gamePhotos,
        puzzlePhoto: restaurant.coverKey === null ? (gamePhotos[0] ?? null) : imageVariantUrl(context.env.BASE_URL, restaurant.coverKey, 960),
        hasActiveDeals,
        tableNumber,
      },
    },
  });
  return context.json(response);
});

publicRoutes.get("/restaurants/:slug/wifi.svg", async (context) => {
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const row = await db.select({ restaurant: restaurants, account: accounts }).from(restaurants)
    .innerJoin(accounts, eq(restaurants.accountId, accounts.id)).where(eq(restaurants.slug, context.req.param("slug"))).get();
  if (row === undefined || !row.account.packBasic || row.restaurant.wifiName === null) return apiError("not_found", 404);
  const wifiPayload = `WIFI:T:WPA;S:${escapeWifi(row.restaurant.wifiName)};P:${escapeWifi(row.restaurant.wifiPassword ?? "")};;`;
  return new Response(qrSvg(wifiPayload), { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "private, max-age=60", "X-Content-Type-Options": "nosniff" } });
});

publicRoutes.post("/events", async (context) => {
  const parsed = PublicEventSchema.safeParse(await parseJson(context.req.raw));
  if (!parsed.success) return apiError("invalid_request", 400);
  const device = await findDevice(context.req.raw, context.env.DB);
  if (device === null) return apiError("unauthorized", 401);
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const joined = await db.select({ restaurant: restaurants, card: cards, account: accounts }).from(restaurants)
    .innerJoin(cards, eq(cards.restaurantId, restaurants.id))
    .innerJoin(accounts, eq(accounts.id, restaurants.accountId))
    .where(and(eq(restaurants.slug, parsed.data.restaurant_slug), eq(cards.code, parsed.data.card_code), eq(cards.status, "active"))).get();
  if (joined === undefined) return apiError("invalid_card", 404);
  if (parsed.data.type === "game_play") {
    const packs: AccountPacks = { basic: joined.account.packBasic, premium: joined.account.packPremium, advanced: joined.account.packAdvanced };
    const blocks = filterBlocks(normaliseBlocks(parseJsonValue(joined.restaurant.blocks)), packs);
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

export async function recordTap(request: Request, env: Env, code: string): Promise<{ location: string; cookie: string | null } | null> {
  if (!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{8}$/u.test(code)) return null;
  const db = drizzle(env.DB, { schema: phaseOneSchema });
  const row = await db.select({ card: cards, restaurant: restaurants }).from(cards)
    .innerJoin(restaurants, eq(cards.restaurantId, restaurants.id)).where(and(eq(cards.code, code), eq(cards.status, "active"))).get();
  if (row === undefined) return null;
  const device = await issueOrResolveDevice(request, env.DB);
  const now = Date.now();
  const prior = await env.DB.prepare("SELECT id FROM events WHERE device_id = ? AND type = 'tap' AND created_at >= ? LIMIT 1")
    .bind(device.id, now - 5 * 60_000).first<{ id: string }>();
  if (prior === null) {
    await env.DB.prepare("INSERT INTO events (id, restaurant_id, card_id, device_id, type, meta, created_at) VALUES (?, ?, ?, ?, 'tap', NULL, ?)")
      .bind(createUlid(now), row.restaurant.id, row.card.id, device.id, now).run();
  }
  const location = new URL(`/r/${row.restaurant.slug}`, env.BASE_URL);
  location.searchParams.set("t", String(row.card.tableNumber));
  location.searchParams.set("c", row.card.code);
  return { location: location.toString(), cookie: device.created ? deviceCookie(device.token) : null };
}

const DeviceResponseSchema = z.object({ data: z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{22}$/u) }) });
const PublicConfigResponseSchema = z.object({
  data: z.union([
    z.strictObject({ status: z.literal("paused") }),
    z.strictObject({
      status: z.enum(["trial", "active", "unpaid"]),
      serverFeatures: z.boolean(),
      turnstileSiteKey: z.string(),
      restaurant: z.object({
        slug: z.string(), name: z.string(), tagline: z.string().nullable(), welcomeMessage: z.string().nullable(), address: z.string().nullable(),
        logoUrl: z.string().url().nullable(), coverUrl: z.string().url().nullable(), coverUrl2x: z.string().url().nullable(),
        coverPosition: CoverPositionSchema, theme: ThemeSchema,
        defaultLanguage: z.enum(["en", "ru"]), googleReviewUrl: z.string().nullable(), social: SocialSchema, contact: z.record(z.string(), z.unknown()),
        hours: DAY_HOURS_SCHEMA.nullable(), openStatus: z.union([z.object({ open: z.literal(true), closesAt: z.string() }), z.object({ open: z.literal(false), opensAt: z.string(), opensInDays: z.number().int().min(0).max(7) })]).nullable(),
        blocks: z.array(z.object({ key: z.string(), enabled: z.boolean() })),
        wifi: z.object({ name: z.string(), password: z.string().nullable() }).nullable(),
        picMenu: z.array(z.object({ id: z.string(), url480: z.string().url(), url960: z.string().url(), sort: z.number() })),
        feedback: z.object({ channel: z.enum(["whatsapp", "instagram"]), target: z.string() }).nullable(),
        gamesEnabled: z.array(z.enum(["snake", "sky-shooter", "block-drop", "truth-dare", "colouring", "memory-match", "sliding-puzzle", "doodle-pad"])), hasActiveDeals: z.boolean(), tableNumber: z.number().nullable(),
        gamePhotos: z.array(z.string().url()).max(6), puzzlePhoto: z.string().url().nullable(),
      }),
    }),
  ]),
});

function imageVariantUrl(baseUrl: string | undefined, key: string, width: 480 | 960 | 1440): string {
  if (baseUrl === undefined) throw new Error("BASE_URL is not configured");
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
