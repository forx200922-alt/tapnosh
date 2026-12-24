import { z } from "zod";
import { FEATURE_BLOCKS } from "./blocks";
import { DAY_HOURS_SCHEMA } from "./opening-hours-schema";
import { RESTAURANT_RADIUS_METRES } from "./constants";

export const ThemeInputSchema = z.strictObject({ background: z.string().regex(/^#[\da-f]{6}$/iu), button: z.string().regex(/^#[\da-f]{6}$/iu), accent: z.string().regex(/^#[\da-f]{6}$/iu) });
export const WebsiteUpdateSchema = z.strictObject({
  name: z.string().trim().min(1).max(60),
  tagline: z.string().trim().max(80).nullable(),
  welcome_message: z.string().trim().max(160).nullable(),
  address: z.string().trim().max(300).nullable(),
  theme: ThemeInputSchema,
  default_language: z.enum(["en", "ru"]),
  google_review_url: z.string().url().refine((value) => { const url = new URL(value); return url.protocol === "https:" && (/(^|\.)google\.com$/iu.test(url.hostname) || url.hostname === "g.page"); }).nullable(),
  social: z.array(z.strictObject({ platform: z.enum(["instagram", "facebook", "tiktok", "whatsapp", "youtube", "website"]), url: z.string().url().refine((value) => new URL(value).protocol === "https:") })).max(6),
  contact: z.strictObject({ phone: z.string().max(32).optional(), whatsapp: z.string().max(32).optional(), email: z.string().email().optional(), map_url: z.string().url().optional() }),
  hours: DAY_HOURS_SCHEMA,
  google_map_location: z.string().max(2048).refine((value) => extractCoordinates(value) !== null).nullable(),
  radius_m: z.number().int().min(RESTAURANT_RADIUS_METRES.min).max(RESTAURANT_RADIUS_METRES.max),
  cover_position: z.strictObject({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }),
  cover_zoom: z.number().min(1).max(3),
  wifi_name: z.string().max(32).nullable(),
  wifi_password: z.string().max(63).nullable(),
  feedback_channel: z.enum(["whatsapp", "instagram"]).nullable(),
  feedback_target: z.string().max(100).nullable(),
  blocks: z.array(z.strictObject({ key: z.enum(FEATURE_BLOCKS), enabled: z.boolean() })),
});

export type WebsiteUpdate = z.infer<typeof WebsiteUpdateSchema>;
export const WebsitePatchSchema = WebsiteUpdateSchema.partial();

export function changedWebsiteFields(current: WebsiteUpdate, saved: WebsiteUpdate): Partial<WebsiteUpdate> {
  return Object.fromEntries(Object.entries(current).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(saved[key as keyof WebsiteUpdate])));
}

export function extractCoordinates(value: string | null): { lat: number; lng: number } | null {
  if (value === null || value.trim() === "") return null;
  const direct = value.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/u);
  if (direct?.[1] !== undefined && direct[2] !== undefined) return validPair(Number(direct[1]), Number(direct[2]));
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || (!/(^|\.)google\.[a-z.]+$/iu.test(url.hostname) && !url.hostname.endsWith("maps.app.goo.gl"))) return null;
    const query = url.searchParams.get("q") ?? url.searchParams.get("ll") ?? url.pathname.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/u)?.slice(1).join(",") ?? null;
    const match = query?.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/u);
    if (match?.[1] === undefined || match[2] === undefined) return null;
    return validPair(Number(match[1]), Number(match[2]));
  } catch { return null; }
}

function validPair(lat: number, lng: number): { lat: number; lng: number } | null {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
