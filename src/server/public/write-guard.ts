import type { MiddlewareHandler } from "hono";
import { z } from "zod";
import { HEARTS_PER_MINUTE_LIMIT, PUBLIC_API_DEFAULT_PER_MINUTE_LIMIT, PUBLIC_API_RATE_WINDOW_MS } from "../../shared/constants";
import { hashDeviceToken } from "./device";

type GuardEnvironment = { Bindings: Env };
const DeviceTokenBoundarySchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{22}$/u).optional() }).passthrough();

export const publicWriteGuard: MiddlewareHandler<GuardEnvironment> = async (context, next) => {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(context.req.method)) return next();
  const url = new URL(context.req.url);
  const origin = context.req.header("origin");
  if (origin !== url.origin) return Response.json({ error: { code: "origin_invalid" } }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const now = Date.now();
  const windowStart = Math.floor(now / PUBLIC_API_RATE_WINDOW_MS) * PUBLIC_API_RATE_WINDOW_MS;
  const path = rateGroup(url.pathname);
  const limit = rateLimit(path);
  const cookie = context.req.header("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith("tn_device="))?.slice("tn_device=".length);
  const authorization = context.req.header("authorization")?.match(/^Bearer ([A-Za-z0-9_-]{22})$/u)?.[1];
  let bootstrapToken: string | undefined;
  if (path === "/api/public/device" || path === "/api/public/heart-device") {
    try {
      const payload: unknown = await context.req.raw.clone().json();
      const parsed = DeviceTokenBoundarySchema.safeParse(payload);
      if (parsed.success) bootstrapToken = parsed.data.token;
    } catch { /* The route returns the request validation error. */ }
  }
  const deviceToken = authorization ?? cookie ?? bootstrapToken;
  const ip = context.req.header("cf-connecting-ip") ?? "unknown";
  const subjects = [`ip:${ip}`];
  if (deviceToken !== undefined && /^[A-Za-z0-9_-]{22}$/u.test(deviceToken)) subjects.push(`device:${await hashDeviceToken(deviceToken)}`);

  for (const subject of subjects) {
    const bucketKey = await hash(`${path}:${subject}`);
    const row = await context.env.DB.prepare(`INSERT INTO public_rate_limits (bucket_key, window_start, request_count)
      VALUES (?, ?, 1) ON CONFLICT(bucket_key, window_start) DO UPDATE SET request_count = request_count + 1
      RETURNING request_count`).bind(bucketKey, windowStart).first<{ request_count: number }>();
    if ((row?.request_count ?? 0) > limit) {
      const retryAfter = String(Math.ceil((windowStart + PUBLIC_API_RATE_WINDOW_MS - now) / 1000));
      console.warn("tapnosh_public_rate_limited", { route: path });
      return Response.json({ error: { code: "rate_limited" } }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": retryAfter } });
    }
  }

  await next();
};

export function rateLimit(path: string): number {
  if (path === "/api/public/events") return 60;
  if (path === "/api/public/dishes/heart") return HEARTS_PER_MINUTE_LIMIT;
  if (path === "/api/public/spin") return 5;
  if (path === "/api/public/trivia/answer") return 60;
  return PUBLIC_API_DEFAULT_PER_MINUTE_LIMIT;
}

function rateGroup(path: string): string {
  if (/^\/api\/public\/dishes\/[^/]+\/heart$/u.test(path)) return "/api/public/dishes/heart";
  if (/^\/api\/public\/vouchers\/[^/]+\/redeem$/u.test(path)) return "/api/public/vouchers/redeem";
  if (/^\/api\/public\/trivia\/[^/]+\/(?:start|answer|state)$/u.test(path)) return path.endsWith("/answer") ? "/api/public/trivia/answer" : path.endsWith("/start") ? "/api/public/trivia/start" : "/api/public/trivia/state";
  return path;
}

async function hash(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
