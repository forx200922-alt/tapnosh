import { Hono } from "hono";
import { createMediaStorage } from "../lib/storage";

type ImageEnvironment = { Bindings: Env };
export const publicImages = new Hono<ImageEnvironment>();

const EDITORIAL_IMAGES = {
  games: "https://images.pexels.com/photos/17768376/pexels-photo-17768376.jpeg?auto=compress&cs=tinysrgb&w=960",
  kids: "https://images.pexels.com/photos/7025517/pexels-photo-7025517.jpeg?auto=compress&cs=tinysrgb&w=960",
  menu: "https://images.unsplash.com/photo-1753029332903-b9724d84ea39?w=960&q=78&fit=crop",
  deals: "https://images.pexels.com/photos/20862562/pexels-photo-20862562.jpeg?auto=compress&cs=tinysrgb&w=960",
} as const;
type EditorialKey = keyof typeof EDITORIAL_IMAGES;

publicImages.get("/editorial/:key", async (context) => {
  const key = context.req.param("key");
  if (!Object.prototype.hasOwnProperty.call(EDITORIAL_IMAGES, key)) return new Response(null, { status: 404 });
  const response = await fetch(EDITORIAL_IMAGES[key as EditorialKey], { cache: "no-store" });
  const type = response.headers.get("Content-Type");
  if (!response.ok || !type?.toLowerCase().startsWith("image/")) return new Response(null, { status: 502 });
  return new Response(response.body, { headers: {
    "Content-Type": type,
    "Cache-Control": "no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
  } });
});

publicImages.get("/*", async (context) => {
  // Hono's wildcard routes do not expose a named '*' parameter.
  const key = context.req.path.slice("/img/".length);
  if (!isSafeImageKey(key)) return new Response(null, { status: 404 });
  const object = await createMediaStorage(context.env).get(key);
  if (object === null || object.contentType === null || !object.contentType.startsWith("image/")) return new Response(null, { status: 404 });
  const headers = new Headers({
    "Content-Type": object.contentType,
    "Cache-Control": "no-store, max-age=0",
    "ETag": object.etag,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
  });
  return new Response(object.body, { headers });
});

export function isSafeImageKey(key: string): boolean {
  // Panel uploads use a ULID; older admin uploads also include a timestamp.
  if (/^restaurants\/[0-9A-HJKMNP-TV-Z]{26}\/(?:logo|cover)-(?:\d{13}-)?[0-9A-HJKMNP-TV-Z]{26}\.webp$/u.test(key)) return true;
  return /^restaurants\/[0-9A-HJKMNP-TV-Z]{26}\/(?:logo|cover|dish|deal|pic_menu|payment_qr)\/[0-9A-HJKMNP-TV-Z]{26}-(?:480|960|1440)\.webp$/u.test(key);
}
