import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { createUlid } from "../../shared/ids";
import { IMAGE_LIMITS } from "../../shared/constants";
import { detectImageType } from "../../shared/image-validation";
import { LandingContentSchema, type LandingContent } from "../../shared/schemas/landing";
import { landingContent, phaseOneSchema } from "../lib/schema";
import { createMediaStorage } from "../lib/storage";
import { buildDefaultLandingContent, LANDING_ROW_ID, loadLandingContent, purgeLandingCache } from "../public/landing";
import type { AdminActor } from "./authentication";

type AdminLandingEnv = { Bindings: Env; Variables: { actor: AdminActor } };

const RESET_SECTIONS = [
  "all",
  "hero",
  "howItWorks",
  "features",
  "whyLoveIt",
  "getStarted",
  "faq",
  "finalCta",
  "contact",
  "footer",
  "sectionOrder",
  "seo",
] as const;

const ResetSectionSchema = z.strictObject({
  section: z.enum(RESET_SECTIONS).default("all"),
});

export const adminLandingRoutes = new Hono<AdminLandingEnv>();

adminLandingRoutes.get("/landing", async (context) => {
  const data = await loadLandingContent(context.env.DB, context.env);
  return context.json({ data }, 200, { "Cache-Control": "no-store" });
});

adminLandingRoutes.put("/landing", async (context) => {
  let raw: unknown;
  try {
    raw = await context.req.json();
  } catch {
    return context.json({ error: { code: "invalid_request", message: "Invalid JSON." } }, 400);
  }
  const parsed = LandingContentSchema.safeParse(raw);
  if (!parsed.success) {
    return context.json(
      { error: { code: "validation_error", message: parsed.error.issues[0]?.message ?? "Invalid landing content." } },
      400,
    );
  }

  const now = Date.now();
  const actor = context.get("actor");
  const serialized = JSON.stringify(parsed.data);

  await context.env.DB.batch([
    context.env.DB.prepare(
      "INSERT INTO landing_content (id, content, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at, updated_by = excluded.updated_by",
    ).bind(LANDING_ROW_ID, serialized, now, actor.id),
    context.env.DB.prepare(
      "INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).bind(createUlid(now + 1), actor.id, "landing.update", LANDING_ROW_ID, JSON.stringify({ updatedAt: now }), now),
  ]);

  await purgeLandingCache(context.req.url);
  return context.json({ data: parsed.data }, 200, { "Cache-Control": "no-store" });
});

adminLandingRoutes.post("/landing/reset", async (context) => {
  let raw: unknown = {};
  try {
    raw = await context.req.json();
  } catch {
    raw = {};
  }
  const parsed = ResetSectionSchema.safeParse(raw);
  if (!parsed.success) {
    return context.json({ error: { code: "invalid_request", message: "Invalid section key." } }, 400);
  }

  const defaults = buildDefaultLandingContent(context.env);
  const current = await loadLandingContent(context.env.DB, context.env);
  const section = parsed.data.section;

  const updated: LandingContent =
    section === "all"
      ? defaults
      : {
          ...current,
          [section]: defaults[section],
        };

  const now = Date.now();
  const actor = context.get("actor");
  await context.env.DB.batch([
    context.env.DB.prepare(
      "INSERT INTO landing_content (id, content, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at, updated_by = excluded.updated_by",
    ).bind(LANDING_ROW_ID, JSON.stringify(updated), now, actor.id),
    context.env.DB.prepare(
      "INSERT INTO audit_log (id, actor_id, action, entity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).bind(createUlid(now + 1), actor.id, "landing.reset", LANDING_ROW_ID, JSON.stringify({ section }), now),
  ]);

  await purgeLandingCache(context.req.url);
  return context.json({ data: updated }, 200, { "Cache-Control": "no-store" });
});

adminLandingRoutes.post("/landing/upload", async (context) => {
  const form = await context.req.formData().catch(() => null);
  if (form === null) {
    return context.json({ error: { code: "invalid_request", message: "Multipart form required." } }, 400);
  }
  const kind = form.get("kind");
  const file = form.get("file");
  if ((kind !== "demoCover" && kind !== "demoLogo") || !(file instanceof File)) {
    return context.json({ error: { code: "invalid_request", message: "Valid kind and image file required." } }, 400);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > IMAGE_LIMITS.compressedBytes) {
    return context.json({ error: { code: "file_too_large", message: "Image must be under 3 MB." } }, 400);
  }

  const detected = detectImageType(bytes);
  if (detected === null) {
    return context.json({ error: { code: "invalid_image", message: "Only JPEG, PNG, and WebP images are allowed." } }, 400);
  }

  const ext = detected === "image/png" ? "png" : detected === "image/webp" ? "webp" : "jpg";
  const key = `landing/${kind}-${createUlid()}.${ext}`;
  const storage = createMediaStorage(context.env);
  await storage.put(key, bytes, {
    contentType: detected,
    cacheControl: "public, max-age=31536000, immutable",
  });

  const db = drizzle(context.env.DB, { schema: phaseOneSchema });
  const existing = await db.select({ content: landingContent.content }).from(landingContent).where(eq(landingContent.id, LANDING_ROW_ID)).get();
  if (existing !== undefined) {
    try {
      const parsed = LandingContentSchema.safeParse(
        typeof existing.content === "string" ? JSON.parse(existing.content) : existing.content,
      );
      if (parsed.success) {
        const oldKey = kind === "demoCover" ? parsed.data.hero.demoCoverKey : parsed.data.hero.demoLogoKey;
        if (oldKey !== null && oldKey.startsWith("landing/")) {
          await storage.delete(oldKey);
        }
      }
    } catch {
      // Ignore cleanup errors.
    }
  }

  return context.json({ data: { key } }, 201, { "Cache-Control": "no-store" });
});
