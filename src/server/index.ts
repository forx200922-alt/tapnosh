import { Hono } from "hono";
import { z } from "zod";
import { createAuth } from "./lib/auth";
import { login } from "./lib/login";
import { refreshAccountStatuses } from "./admin/accounts/status-cron";
import { dayKey } from "../shared/time";
import { adminApi } from "./admin/authentication";
import { publicRoutes, recordTap } from "./public/routes";
import { publicImages } from "./public/images";
import { panelApi } from "./panel/routes";
import { cleanupTriviaRooms } from "./public/trivia";

type WorkerEnvironment = { Bindings: Env };

const SECURITY_HEADERS = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' https://challenges.cloudflare.com; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "geolocation=(self), camera=(), microphone=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
} as const;

const HealthResponseSchema = z.object({
  data: z.object({ status: z.literal("ok") }),
});

const app = new Hono<WorkerEnvironment>();

app.use("*", async (context, next) => {
  await next();
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    context.header(name, value);
  }
});

app.get("/api/health", (context) => {
  const response = HealthResponseSchema.parse({ data: { status: "ok" } });
  return context.json(response);
});

app.post("/api/auth/login", (context) => login(context.req.raw, context.env));
app.route("/api/admin", adminApi);
app.route("/api/panel", panelApi);
app.route("/api/public", publicRoutes);
app.route("/img", publicImages);

app.get("/t/:code", async (context) => {
  const result = await recordTap(context.req.raw, context.env, context.req.param("code"));
  if (result === null) return context.json({ error: { code: "not_found", message: "Card not found." } }, 404);
  if (result.cookie !== null) context.header("Set-Cookie", result.cookie);
  context.header("Cache-Control", "private, no-store");
  return context.redirect(result.location, 302);
});

app.get("/r/:slug/service-worker.js", async (context) => {
  const slug = context.req.param("slug");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug)) return context.notFound();
  const asset = await context.env.ASSETS.fetch(new URL("/page/service-worker.js", context.req.url));
  if (!asset.ok) return context.notFound();
  const headers = new Headers(asset.headers);
  headers.set("Content-Type", "text/javascript; charset=utf-8");
  headers.set("Service-Worker-Allowed", `/r/${slug}`);
  headers.set("Cache-Control", "no-cache");
  return new Response(asset.body, { status: asset.status, headers });
});

app.on(["GET", "POST"], "/api/auth/*", (context) => {
  const auth = createAuth(context.env);
  return auth.handler(context.req.raw);
});

app.all("*", async (context) => {
  const { pathname } = new URL(context.req.url);
  let assetPath = pathname;

  if (pathname === "/" || pathname.startsWith("/r/") || pathname === "/privacy" || pathname === "/terms") {
    assetPath = "/page/";
  } else if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    assetPath = pathname === "/admin" ? "/admin/" : pathname;
  } else if (pathname === "/panel" || pathname.startsWith("/panel/")) {
    assetPath = pathname === "/panel" ? "/panel/" : pathname;
  }

  const assetUrl = new URL(context.req.url);
  assetUrl.pathname = assetPath;
  return context.env.ASSETS.fetch(new Request(assetUrl, context.req.raw));
});

export { app };

export default {
  fetch: (request: Request, environment: Env, executionContext: ExecutionContext) =>
    app.fetch(request, environment, executionContext),
  scheduled: (controller: ScheduledController, environment: Env, executionContext: ExecutionContext) => {
    executionContext.waitUntil(Promise.all([
      refreshAccountStatuses(environment.DB, dayKey(new Date(controller.scheduledTime))),
      cleanupTriviaRooms(environment.DB, controller.scheduledTime),
    ]));
  },
};
