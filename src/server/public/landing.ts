import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { createUlid } from "../../shared/ids";
import { DEFAULT_LANDING_CONTENT } from "../../shared/landing-defaults";
import { LandingContentSchema, LandingCtaEventSchema, type LandingContent } from "../../shared/schemas/landing";
import { dayKey } from "../../shared/time";
import { landingContent, landingCtaEvents, phaseOneSchema } from "../lib/schema";

type PublicLandingEnv = { Bindings: Env };

export const LANDING_ROW_ID = "default";

export function buildDefaultLandingContent(env?: Pick<Env, "TAPNOSH_WHATSAPP">): LandingContent {
  const digits = env?.TAPNOSH_WHATSAPP?.replace(/\D/gu, "") ?? "";
  if (!/^\d{10,15}$/u.test(digits)) {
    return DEFAULT_LANDING_CONTENT;
  }
  const whatsappUrl = `https://wa.me/${digits}`;
  const trialText = encodeURIComponent("Hi Tapnosh! I would like to start my 7-day free trial.");
  return {
    ...DEFAULT_LANDING_CONTENT,
    contact: {
      ...DEFAULT_LANDING_CONTENT.contact,
      whatsappNumber: `+${digits}`,
      whatsappUrl,
      trialWhatsappUrl: `${whatsappUrl}?text=${trialText}`,
    },
  };
}

export async function loadLandingContent(dbBinding: D1Database, env?: Pick<Env, "TAPNOSH_WHATSAPP">): Promise<LandingContent> {
  const db = drizzle(dbBinding, { schema: phaseOneSchema });
  const row = await db.select({ content: landingContent.content }).from(landingContent).where(eq(landingContent.id, LANDING_ROW_ID)).get();
  if (row === undefined) {
    return buildDefaultLandingContent(env);
  }
  let raw: unknown = null;
  try {
    raw = typeof row.content === "string" ? (JSON.parse(row.content) as unknown) : row.content;
  } catch {
    raw = null;
  }
  const parsed = LandingContentSchema.safeParse(raw);
  return parsed.success ? parsed.data : buildDefaultLandingContent(env);
}

export function landingCacheKey(requestUrl: string): Request {
  const url = new URL("/api/public/landing", requestUrl);
  return new Request(url.toString(), { method: "GET" });
}

export async function purgeLandingCache(requestUrl: string): Promise<void> {
  try {
    if (typeof caches !== "undefined" && "default" in caches) {
      await (caches as unknown as { default: Cache }).default.delete(landingCacheKey(requestUrl));
    }
  } catch {
    // Cache API may not be present in unit tests.
  }
}

export const publicLandingRoutes = new Hono<PublicLandingEnv>();

publicLandingRoutes.get("/landing", async (context) => {
  const cacheKey = landingCacheKey(context.req.url);
  try {
    if (typeof caches !== "undefined" && "default" in caches) {
      const cached = await (caches as unknown as { default: Cache }).default.match(cacheKey);
      if (cached !== undefined) return cached;
    }
  } catch {
    // Ignore cache lookup errors.
  }

  const data = await loadLandingContent(context.env.DB, context.env);
  const response = context.json({ data }, 200, { "Cache-Control": "public, max-age=60" });

  try {
    if (typeof caches !== "undefined" && "default" in caches) {
      await (caches as unknown as { default: Cache }).default.put(cacheKey, response.clone());
    }
  } catch {
    // Ignore cache write errors.
  }

  return response;
});

publicLandingRoutes.post("/landing/cta", async (context) => {
  let raw: unknown;
  try {
    raw = await context.req.json();
  } catch {
    return context.json({ error: { code: "invalid_request", message: "Invalid JSON." } }, 400);
  }
  const parsed = LandingCtaEventSchema.safeParse(raw);
  if (!parsed.success) {
    return context.json({ error: { code: "invalid_request", message: "Invalid CTA key." } }, 400);
  }
  const now = Date.now();
  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  await db.insert(landingCtaEvents).values({
    id: createUlid(now),
    ctaKey: parsed.data.cta,
    dayKey: dayKey(new Date(now)),
    createdAt: new Date(now),
  });
  return context.json({ data: { recorded: true } }, 201, { "Cache-Control": "no-store" });
});
