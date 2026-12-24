import { z } from "zod";

export const YoutubeIdSchema = z.string().regex(/^[A-Za-z0-9_-]{11}$/u);
export const CartoonIdSchema = z.string().min(1).max(64);
export const CartoonTitleSchema = z.string().trim().min(1).max(200);
export const CartoonPublicSchema = z.strictObject({ youtube_id: YoutubeIdSchema, title: CartoonTitleSchema });
export const CartoonSchema = CartoonPublicSchema.extend({
  id: CartoonIdSchema, sort_order: z.number().int().nonnegative(), is_active: z.boolean(),
  status: z.enum(["ok", "unavailable"]), last_checked_at: z.number().int(),
  created_at: z.number().int(), updated_at: z.number().int(),
});
export const CartoonCreateSchema = z.strictObject({ url: z.string().trim().min(1).max(2048) });
export const CartoonUpdateSchema = z.strictObject({ title: CartoonTitleSchema.optional(), is_active: z.boolean().optional() })
  .refine((value) => value.title !== undefined || value.is_active !== undefined);
export const CartoonReorderSchema = z.strictObject({ ids: z.array(CartoonIdSchema) })
  .refine(({ ids }) => new Set(ids).size === ids.length);

export function parseYoutubeId(input: string): string | null {
  let url: URL;
  const trimmed = input.trim();
  const address = /^(?:(?:www\.|m\.)?youtube\.com|youtu\.be)\//iu.test(trimmed) ? `https://${trimmed}` : trimmed;
  try { url = new URL(address); } catch { return null; }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  let candidate: string | null = null;
  if (host === "youtu.be") {
    candidate = /^\/([^/]+)\/?$/u.exec(url.pathname)?.[1] ?? null;
  } else if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(host)) {
    if (url.pathname === "/watch" && url.searchParams.getAll("v").length === 1) candidate = url.searchParams.get("v");
    else candidate = /^\/(?:shorts|embed)\/([^/]+)\/?$/u.exec(url.pathname)?.[1] ?? null;
  }
  return YoutubeIdSchema.safeParse(candidate).data ?? null;
}
