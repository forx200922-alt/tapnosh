import { Hono } from "hono";
import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { z } from "zod";
import { SUPPORT_SCREENSHOT_MAX_BYTES, SUPPORT_SUBMISSION_RATE_LIMIT, SUPPORT_SUBMISSION_RATE_WINDOW_MS } from "../../shared/constants";
import { createUlid } from "../../shared/ids";
import { nowTimestamp } from "../../shared/time";
import { validateImageBytes } from "../../shared/image-validation";
import { createAuth } from "../lib/auth";
import { authSchema, user } from "../lib/auth-schema";
import { phaseOneSchema, restaurants } from "../lib/schema";
import { createMediaStorage } from "../lib/storage";
import { verifyTurnstile } from "./turnstile";

type HelpEnvironment = { Bindings: Env };
export const publicSupportRoutes = new Hono<HelpEnvironment>();

const SupportSubmissionSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  restaurant_name: z.string().trim().min(1).max(120),
  restaurant_id: z.string().trim().min(1).max(64).optional(),
  phone: z.string().trim().min(3).max(40).optional(),
  email: z.string().trim().email().max(254).optional(),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(5000),
  turnstile: z.string().min(1).max(2048),
}).superRefine((body, context) => {
  if (body.phone === undefined && body.email === undefined) context.addIssue({ code: "custom", path: ["phone"], message: "contact_required" });
});

const HelpConfigSchema = z.strictObject({ data: z.strictObject({ turnstileSiteKey: z.string() }) });
const HelpSubmitResponseSchema = z.strictObject({ data: z.strictObject({ id: z.string() }) });

publicSupportRoutes.get("/support/config", (context) => context.json(HelpConfigSchema.parse({ data: { turnstileSiteKey: context.env.TURNSTILE_SITE_KEY ?? "" } }), 200, { "Cache-Control": "no-store" }));

publicSupportRoutes.post("/support", async (context) => {
  const now = nowTimestamp();
  const ip = context.req.header("cf-connecting-ip")?.trim() || "unknown";
  if (!await allowSupportSubmission(context.env.DB, ip, now)) return supportError("rate_limited", 429);

  let form: FormData;
  try { form = await context.req.raw.formData(); }
  catch { return supportError("invalid_request", 400); }
  const values = {
    name: formText(form, "name"),
    restaurant_name: formText(form, "restaurant_name"),
    ...(formText(form, "restaurant_id") === "" ? {} : { restaurant_id: formText(form, "restaurant_id") }),
    ...(formText(form, "phone") === "" ? {} : { phone: formText(form, "phone") }),
    ...(formText(form, "email") === "" ? {} : { email: formText(form, "email") }),
    subject: formText(form, "subject"),
    message: formText(form, "message"),
    turnstile: formText(form, "turnstile"),
  };
  const parsed = SupportSubmissionSchema.safeParse(values);
  if (!parsed.success) return supportError("invalid_request", 400);
  if (!await verifyTurnstile(parsed.data.turnstile, ip === "unknown" ? null : ip, context.env.TURNSTILE_SECRET_KEY ?? "")) return supportError("turnstile_failed", 403);

  const fileEntry = form.get("screenshot");
  if (typeof fileEntry === "string" && fileEntry.length > 0) return supportError("invalid_image", 400);
  const file = typeof fileEntry === "string" || fileEntry === null || fileEntry.name === "" ? null : fileEntry;
  if (file !== null && file.size > SUPPORT_SCREENSHOT_MAX_BYTES) return supportError("image_too_large", 400);

  const restaurant = await findLinkedRestaurant(context.env, context.req.raw.headers, parsed.data.restaurant_id, parsed.data.restaurant_name);
  if (restaurant === "invalid") return supportError("invalid_restaurant", 400);

  const id = createUlid(now);
  let screenshotKey: string | null = null;
  let screenshotType: string | null = null;
  const storage = createMediaStorage(context.env);
  if (file !== null) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const validation = validateImageBytes(bytes, file.type, SUPPORT_SCREENSHOT_MAX_BYTES);
    if (!validation.ok) return supportError(validation.reason === "too_large" ? "image_too_large" : "invalid_image", 400);
    screenshotKey = `support/${id}/${createUlid(now + 1)}.${validation.extension}`;
    screenshotType = validation.mediaType;
    await storage.put(screenshotKey, bytes, { contentType: validation.mediaType, cacheControl: "private, no-store" });
  }

  try {
    await context.env.DB.prepare(`INSERT INTO support_messages
      (id, name, restaurant_name, restaurant_id, phone, email, subject, message, screenshot_key, screenshot_content_type, status, internal_note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', NULL, ?)`)
      .bind(id, parsed.data.name, restaurant?.name ?? parsed.data.restaurant_name, restaurant?.id ?? null, parsed.data.phone ?? null, parsed.data.email ?? null, parsed.data.subject, parsed.data.message, screenshotKey, screenshotType, now).run();
  } catch {
    if (screenshotKey !== null) await storage.delete(screenshotKey).catch(() => undefined);
    return supportError("server_error", 500);
  }
  return context.json(HelpSubmitResponseSchema.parse({ data: { id } }), 201, { "Cache-Control": "no-store" });
});

export async function allowSupportSubmission(database: D1Database, ip: string, now: number): Promise<boolean> {
  const windowStart = Math.floor(now / SUPPORT_SUBMISSION_RATE_WINDOW_MS) * SUPPORT_SUBMISSION_RATE_WINDOW_MS;
  const bucketKey = await hashIp(ip);
  const row = await database.prepare(`INSERT INTO public_rate_limits (bucket_key, window_start, request_count)
    VALUES (?, ?, 1) ON CONFLICT(bucket_key, window_start) DO UPDATE SET request_count = request_count + 1
    RETURNING request_count`).bind(bucketKey, windowStart).first<{ request_count: number }>();
  return (row?.request_count ?? SUPPORT_SUBMISSION_RATE_LIMIT + 1) <= SUPPORT_SUBMISSION_RATE_LIMIT;
}

async function hashIp(ip: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`support:${ip}`));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function findLinkedRestaurant(env: Env, headers: Headers, restaurantId: string | undefined, submittedName: string) {
  let session = null;
  try { session = await createAuth(env).api.getSession({ headers }); } catch { session = null; }
  if (session === null) return null;
  const authDb = drizzle(env.DB, { schema: authSchema });
  const actor = await authDb.select({ role: user.role, accountId: user.accountId }).from(user).where(eq(user.id, session.user.id)).get();
  if (actor?.role !== "owner" || actor.accountId === null) return null;
  const appDb = drizzle(env.DB, { schema: phaseOneSchema });
  if (restaurantId !== undefined) {
    const selected = await appDb.select({ id: restaurants.id, name: restaurants.name }).from(restaurants)
      .where(and(eq(restaurants.id, restaurantId), eq(restaurants.accountId, actor.accountId), isNull(restaurants.deletedAt))).get();
    return selected ?? "invalid";
  }
  const owned = await appDb.select({ id: restaurants.id, name: restaurants.name }).from(restaurants)
    .where(and(eq(restaurants.accountId, actor.accountId), isNull(restaurants.deletedAt))).all();
  if (owned.length === 1) return owned[0] ?? null;
  const matchingName = owned.filter(({ name }) => name.toLocaleLowerCase() === submittedName.toLocaleLowerCase());
  return matchingName.length === 1 ? matchingName[0] ?? null : null;
}

function formText(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

function supportError(code: string, status: number): Response {
  return Response.json({ error: { code } }, { status, headers: { "Cache-Control": "no-store" } });
}

