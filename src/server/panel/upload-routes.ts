import { Hono, type Context } from "hono";
import { z } from "zod";
import { createUlid } from "../../shared/ids";
import { en } from "../../shared/i18n/en";
import { validateImageBytes } from "../../shared/image-validation";
import { createR2Storage } from "../lib/storage";
import { getPanelRestaurantAccess } from "./access";
import type { PanelEnvironment } from "./routes";

export const panelUploadRoutes = new Hono<PanelEnvironment>();

panelUploadRoutes.post("/", async (context) => {
  const form = await context.req.raw.formData().catch(() => null);
  if (form === null) return apiError("invalid_request", 400);
  const parsed = UploadFieldsSchema.safeParse({ restaurantId: form.get("restaurant_id"), kind: form.get("kind") });
  if (!parsed.success) return apiError("invalid_request", 400);
  const restaurant = await getAccess(context, parsed.data.restaurantId, parsed.data.kind);
  if (restaurant instanceof Response) return restaurant;

  const file480 = form.get("w480");
  const file960 = form.get("w960");
  if (!(file480 instanceof File) || !(file960 instanceof File) || file480.size > 3 * 1024 * 1024 || file960.size > 3 * 1024 * 1024) return apiError("invalid_image", 400);
  const [bytes480, bytes960] = await Promise.all([file480.arrayBuffer(), file960.arrayBuffer()]);
  const validated480 = validateImageBytes(new Uint8Array(bytes480), file480.type, 3 * 1024 * 1024);
  const validated960 = validateImageBytes(new Uint8Array(bytes960), file960.type, 3 * 1024 * 1024);
  if (!validated480.ok || !validated960.ok || validated480.mediaType !== "image/webp" || validated960.mediaType !== "image/webp") return apiError("invalid_image", 400);

  const id = createUlid();
  const kind = parsed.data.kind;
  const baseKey = `restaurants/${restaurant.restaurant.id}/${kind}/${id}`;
  const key480 = `${baseKey}-480.webp`;
  const key960 = `${baseKey}-960.webp`;
  const storage = createR2Storage(context.env.MEDIA);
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
  const pack = kind === "pic_menu" ? "basic" as const : "premium" as const;
  const access = await getPanelRestaurantAccess(context.env.DB, restaurantId, context.get("actor").accountId, pack);
  if (access.ok) return access;
  return apiError(access.code, access.code === "not_found" ? 404 : 403);
}

function apiError(code: string, status: number): Response {
  const messages: Record<string, string> = {
    invalid_request: en.invalidRequest,
    invalid_image: en.invalidImage,
    not_found: en.notFound,
    pack_required: en.packRequired,
    server_features_disabled: en.serverFeaturesDisabled,
    upload_failed: en.serverError,
  };
  return Response.json({ error: { code, message: messages[code] ?? en.serverError } }, { status });
}

const UploadFieldsSchema = z.strictObject({ restaurantId: z.string().min(1), kind: z.enum(["dish", "deal", "pic_menu", "payment_qr"]) });
