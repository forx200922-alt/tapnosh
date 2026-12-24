import { Hono, type Context } from "hono";
import { z } from "zod";
import { createUlid } from "../../shared/ids";
import { IMAGE_KIND_MAX_BYTES, PIC_MENU_MAX_IMAGE_HEIGHT } from "../../shared/constants";
import { en } from "../../shared/i18n/en";
import { imageDimensionsMatch, validateImageBytes } from "../../shared/image-validation";
import { createMediaStorage } from "../lib/storage";
import { getPanelRestaurantAccess } from "./access";
import type { PanelEnvironment } from "./routes";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { phaseOneSchema, restaurants } from "../lib/schema";
import { loadOwnedRestaurant } from "./access";
import { invalidateRestaurantConfigCache } from "../public/config-cache";

export const panelUploadRoutes = new Hono<PanelEnvironment>();

panelUploadRoutes.post("/", async (context) => {
  const form = await context.req.raw.formData().catch(() => null);
  if (form === null) return apiError("invalid_request", 400);
  if (form.get("kind") === "logo" || form.get("kind") === "cover") {
    const parsed = z.strictObject({ restaurant_id: z.string().min(1), kind: z.enum(["logo", "cover"]), image: z.instanceof(File) }).safeParse(Object.fromEntries(form));
    if (!parsed.success) return apiError("invalid_request", 400);
    const { restaurant_id: id, kind, image } = parsed.data;
    const owned = await loadOwnedRestaurant(context.env.DB, id, context.get("actor").accountId);
    if (!owned) return apiError("not_found", 404);
    if (image.size > IMAGE_KIND_MAX_BYTES[kind]) return apiError("invalid_image", 400);
    const bytes = new Uint8Array(await image.arrayBuffer());
    const valid = validateImageBytes(bytes, image.type, IMAGE_KIND_MAX_BYTES[kind]);
    if (!valid.ok || valid.mediaType !== "image/webp") return apiError("invalid_image", 400);
    const dimensions = kind === "logo" ? { minWidth: 500, minHeight: 500, maxWidth: 512, maxHeight: 512 } : { minWidth: 1600, minHeight: 600, maxWidth: 1600, maxHeight: 4000 };
    if (!imageDimensionsMatch(bytes, dimensions)) return apiError("image_dimensions_invalid", 400);
    const storage = createMediaStorage(context.env);
    const key = `restaurants/${id}/${kind}-${createUlid()}.webp`;
    const previous = kind === "logo" ? owned.restaurant.logoKey : owned.restaurant.coverKey;
    await storage.put(key, bytes, { contentType: "image/webp", cacheControl: "no-store" });
    const db = drizzle(context.env.DB, { schema: phaseOneSchema });
    try {
      await db.update(restaurants).set(kind === "logo" ? { logoKey: key } : { coverKey: key })
        .where(and(eq(restaurants.id, id), eq(restaurants.accountId, context.get("actor").accountId))).run();
    } catch (error) { await storage.delete(key); throw error; }
    await invalidateRestaurantConfigCache(context.env.DB, context.env.BASE_URL, id);
    if (previous) {
      const base = previous.replace(/-\d+\.webp$/u, "");
      const oldKeys = /\/(?:logo|cover)\//u.test(previous)
        ? (kind === "logo" ? [480, 960] : [960, 1440]).map((width) => `${base}-${width}.webp`)
        : [previous];
      await Promise.all(oldKeys.map((old) => storage.delete(old)));
    }
    return context.json({ data: { kind, key } }, 201);
  }
  const parsed = UploadFieldsSchema.safeParse({ restaurantId: form.get("restaurant_id"), kind: form.get("kind") });
  if (!parsed.success) return apiError("invalid_request", 400);
  const restaurant = await getAccess(context, parsed.data.restaurantId, parsed.data.kind);
  if (restaurant instanceof Response) return restaurant;

  const file480 = form.get("w480");
  const file960 = form.get("w960");
  if (!(file480 instanceof File) || !(file960 instanceof File) || file480.size > IMAGE_KIND_MAX_BYTES[parsed.data.kind] || file960.size > IMAGE_KIND_MAX_BYTES[parsed.data.kind]) return apiError("invalid_image", 400);
  const [bytes480, bytes960] = await Promise.all([file480.arrayBuffer(), file960.arrayBuffer()]);
  const validated480 = validateImageBytes(new Uint8Array(bytes480), file480.type, IMAGE_KIND_MAX_BYTES[parsed.data.kind]);
  const validated960 = validateImageBytes(new Uint8Array(bytes960), file960.type, IMAGE_KIND_MAX_BYTES[parsed.data.kind]);
  if (!validated480.ok || !validated960.ok || validated480.mediaType !== "image/webp" || validated960.mediaType !== "image/webp") return apiError("invalid_image", 400);
  const maxHeight = parsed.data.kind === "pic_menu" ? PIC_MENU_MAX_IMAGE_HEIGHT : 8000;
  if (!imageDimensionsMatch(new Uint8Array(bytes480), { minWidth: 480, minHeight: 1, maxWidth: 480, maxHeight })
    || !imageDimensionsMatch(new Uint8Array(bytes960), { minWidth: 960, minHeight: 1, maxWidth: 960, maxHeight })) return apiError("image_dimensions_invalid", 400);

  const id = createUlid();
  const kind = parsed.data.kind;
  const baseKey = `restaurants/${restaurant.restaurant.id}/${kind}/${id}`;
  const key480 = `${baseKey}-480.webp`;
  const key960 = `${baseKey}-960.webp`;
  const storage = createMediaStorage(context.env);
  try {
    await storage.put(key480, new Uint8Array(bytes480), { contentType: "image/webp", cacheControl: "public, max-age=31536000, immutable" });
    await storage.put(key960, new Uint8Array(bytes960), { contentType: "image/webp", cacheControl: "public, max-age=31536000, immutable" });
  } catch {
    await Promise.all([storage.delete(key480), storage.delete(key960)]);
    return apiError("upload_failed", 500);
  }
  return context.json({ data: { kind, baseKey, keys: { w480: key480, w960: key960 } } }, 201);
});

async function getAccess(context: Context<PanelEnvironment>, restaurantId: string, kind: z.infer<typeof UploadFieldsSchema>["kind"]) {
  const feature = kind === "pic_menu" ? "pic_menu" as const : kind === "dish" ? "menu" as const : kind === "deal" ? "deals" as const : "payment_details" as const;
  const access = await getPanelRestaurantAccess(context.env.DB, restaurantId, context.get("actor").accountId, feature);
  if (access.ok) return access;
  return apiError(access.code, access.code === "not_found" ? 404 : 403);
}

function apiError(code: string, status: number): Response {
  const messages: Record<string, string> = {
    invalid_request: en.invalidRequest,
    invalid_image: en.invalidImage,
    image_dimensions_invalid: en.imageDimensionsInvalid,
    not_found: en.notFound,
    pack_required: en.packRequired,
    server_features_disabled: en.serverFeaturesDisabled,
    upload_failed: en.serverError,
  };
  return Response.json({ error: { code, message: messages[code] ?? en.serverError } }, { status });
}

const UploadFieldsSchema = z.strictObject({ restaurantId: z.string().min(1), kind: z.enum(["dish", "deal", "pic_menu", "payment_qr"]) });
