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
import { publicWriteGuard } from "./public/write-guard";
import { cleanupPublicRetention } from "./public/retention";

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

app.use("/api/public/*", publicWriteGuard);
app.use("/api/*", async (context, next) => {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(context.req.method)) return next();
  const url = new URL(context.req.url);
  if (context.req.header("origin") !== url.origin) return context.json({ error: { code: "origin_invalid" } }, 403, { "Cache-Control": "no-store" });
  await next();
});

app.use("*", async (context, next) => {
  await next();
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    context.header(name, value);
  }
});

app.get("/api/health", async (context) => {
  try {
    await context.env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
    const response = HealthResponseSchema.parse({ data: { status: "ok" } });
    return context.json(response, 200, { "Cache-Control": "no-store" });
  } catch {
    console.warn("tapnosh_health_check_failed", { requestId: context.req.header("cf-ray") ?? "unavailable" });
    return context.json({ error: { code: "server_error" } }, 503, { "Cache-Control": "no-store" });
  }
});

app.post("/api/auth/login", (context) => login(context.req.raw, context.env));
app.route("/api/admin", adminApi);
app.route("/api/panel", panelApi);
app.route("/api/public", publicRoutes);
app.route("/img", publicImages);

app.get("/t/:code", async (context) => {
  const result = await recordTap(context.env, context.req.param("code"));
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

app.get("/r/:slug/assets/:file", async (context) => {
  const slug = context.req.param("slug");
  const file = context.req.param("file");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug) || !/^[A-Za-z0-9._-]+$/u.test(file)) return context.notFound();
  const asset = await context.env.ASSETS.fetch(new URL(`/page/assets/${file}`, context.req.url));
  if (!asset.ok) return context.notFound();
  const headers = new Headers(asset.headers);
  if (file.endsWith(".js")) headers.set("Content-Type", "text/javascript; charset=utf-8");
  return new Response(asset.body, { status: asset.status, headers });
});

app.on(["GET", "POST"], "/api/auth/*", (context) => {
  const auth = createAuth(context.env);
  return auth.handler(context.req.raw);
});

app.all("*", async (context) => {
  const { pathname } = new URL(context.req.url);
  let assetPath = pathname;

  if (pathname === "/") {
    assetPath = "/landing/";
  } else if (pathname.startsWith("/r/") || pathname === "/privacy" || pathname === "/terms") {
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

app.onError((exception, context) => {
  const requestId = context.req.header("cf-ray") ?? "unavailable";
  const route = routeLabel(new URL(context.req.url).pathname);
  console.error("tapnosh_worker_error", { requestId, route, status: 500, role: null, accountId: null, errorCode: "server_error", errorName: exception.name, error: new Error("Unhandled Worker error") });
  return context.json({ error: { code: "server_error" } }, 500, { "Cache-Control": "no-store" });
});

export { app };

function routeLabel(pathname: string): string {
  if (pathname.startsWith("/api/public/")) {
    const suffix = pathname.slice("/api/public/".length).split("/");
    if (suffix[0] === "trivia") return `public/trivia/${suffix.length > 2 && ["start", "answer", "state", "score"].includes(suffix.at(-1) ?? "") ? suffix.at(-1) : suffix[1] ?? "unknown"}`;
    if (suffix[0] === "vouchers") return "public/vouchers/action";
    if (suffix[0] === "dishes") return "public/dishes/action";
    return `public/${suffix[0] ?? "unknown"}`;
  }
  if (pathname.startsWith("/api/panel/")) return "panel";
  if (pathname.startsWith("/api/admin/")) return "admin";
  if (pathname.startsWith("/api/auth/")) return "auth";
  return "static";
}

export default {
  fetch: (request: Request, environment: Env, executionContext: ExecutionContext) =>
    app.fetch(request, environment, executionContext),
  scheduled: (controller: ScheduledController, environment: Env, executionContext: ExecutionContext) => {
    executionContext.waitUntil(Promise.all([
      refreshAccountStatuses(environment.DB, dayKey(new Date(controller.scheduledTime))),
      cleanupTriviaRooms(environment.DB, controller.scheduledTime),
      cleanupPublicRetention(environment.DB, controller.scheduledTime),
    ]));
  },
};
