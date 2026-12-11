import { Hono } from "hono";
import { createMediaStorage } from "../lib/storage";

type ImageEnvironment = { Bindings: Env };
export const publicImages = new Hono<ImageEnvironment>();

publicImages.get("/*", async (context) => {
  const key = context.req.param("*") ?? "";
  if (!isSafeImageKey(key)) return new Response(null, { status: 404 });
  const object = await createMediaStorage(context.env).get(key);
  if (object === null || object.contentType === null || !object.contentType.startsWith("image/")) return new Response(null, { status: 404 });
  const headers = new Headers({
    "Content-Type": object.contentType,
    "Cache-Control": "public, max-age=31536000, immutable",
    "ETag": object.etag,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
  });
  if (object.cacheControl === "no-cache") headers.set("Cache-Control", "no-cache");
  return new Response(object.body, { headers });
});

export function isSafeImageKey(key: string): boolean {
  return /^restaurants\/[0-9A-HJKMNP-TV-Z]{26}\/(?:logo|cover|dish|deal|pic_menu|payment_qr)\/[0-9A-HJKMNP-TV-Z]{26}-(?:480|960|1440)\.webp$/u.test(key);
}
