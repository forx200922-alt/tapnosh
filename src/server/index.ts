import { Hono } from "hono";
import { z } from "zod";
import { createAuth } from "./lib/auth";
import { login } from "./lib/login";
import { refreshAccountStatuses } from "./admin/accounts/status-cron";
import { dayKey } from "../shared/time";
import { adminApi } from "./admin/authentication";
import { getDinerImagePreloadLink, publicRoutes, recordTap } from "./public/routes";
import { publicLandingRoutes } from "./public/landing";
import { publicImages } from "./public/images";
import { panelApi } from "./panel/routes";
import { cleanupTriviaRooms } from "./public/trivia";
import { syncOpenTriviaQuestions } from "./public/trivia-sync";
import { publicWriteGuard } from "./public/write-guard";
import { cleanupPublicRetention } from "./public/retention";
import { purgeExpiredRestaurants } from "./admin/restaurant-retention";
import { en } from "../shared/i18n/en";
import { ur } from "../shared/i18n/ur";

type WorkerEnvironment = { Bindings: Env };
const GAME_ASSET_PATH_SCHEMA = z.string().min(1).max(240).regex(/^(?:[A-Za-z0-9][A-Za-z0-9._-]*\/)*[A-Za-z0-9][A-Za-z0-9._-]*$/u);

const SECURITY_HEADERS = {
    "Content-Security-Policy": "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src 'self' https://challenges.cloudflare.com https://h5p.org https://html-classic.itch.zone https://www.youtube-nocookie.com; img-src 'self' data: blob: https://i.ytimg.com; style-src 'self' 'unsafe-inline'; connect-src 'self' https://challenges.cloudflare.com; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "geolocation=(self), camera=(), microphone=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
} as const;

const HealthResponseSchema = z.object({
  data: z.object({ status: z.literal("ok") }),
});
const PublicSiteConfigSchema = z.strictObject({ data: z.strictObject({ whatsappUrl: z.string().url().nullable() }) });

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
  const pathname = new URL(context.req.url).pathname;
  if (pathname.startsWith("/page/games/") || /^\/r\/[a-z0-9]+(?:-[a-z0-9]+)*\/game-assets\//u.test(pathname)) {
    context.header("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'self' data: blob:; font-src 'self' data:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'");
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

app.get("/api/public/site-config", async (context) => {
  const number = context.env.TAPNOSH_WHATSAPP?.replace(/\D/gu, "") ?? "";
  const whatsappUrl = /^\d{10,15}$/u.test(number) ? `https://wa.me/${number}` : null;
  return context.json(PublicSiteConfigSchema.parse({ data: { whatsappUrl } }), 200, { "Cache-Control": "public, max-age=0, must-revalidate" });
});

app.get("/help", (context) => helpAsset(context.req.url, context.env.ASSETS));
app.get("/help/", (context) => helpAsset(context.req.url, context.env.ASSETS));

app.post("/api/auth/login", (context) => login(context.req.raw, context.env));
app.route("/api/admin", adminApi);
app.route("/api/panel", panelApi);
app.route("/api/public", publicLandingRoutes);
app.route("/api/public", publicRoutes);
app.route("/img", publicImages);

app.get("/r/:slug/game-assets/*", async (context) => {
  const slug = context.req.param("slug");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug)) return context.notFound();
  const pathname = new URL(context.req.url).pathname;
  const assetPath = pathname.slice(`/r/${slug}/game-assets/`.length);
  const parsed = GAME_ASSET_PATH_SCHEMA.safeParse(assetPath);
  if (!parsed.success) return context.notFound();
  const pathForFetch = parsed.data.replace(/(^|\/)index\.html$/u, "$1");
  const assetUrl = new URL(`/page/games/${pathForFetch}`, context.req.url);
  assetUrl.search = new URL(context.req.url).search;
  const assetRequest = parsed.data.startsWith("h5p-memory/") ? new Request(assetUrl) : new Request(assetUrl, context.req.raw);
  const asset = await context.env.ASSETS.fetch(assetRequest);
  if (!asset.ok) return context.notFound();
  const headers = new Headers(asset.headers);
  headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  if (parsed.data.endsWith(".js")) headers.set("Content-Type", "text/javascript; charset=utf-8");
  return new Response(asset.body, { status: asset.status, headers });
});

app.get("/t/:code", async (context) => {
  const result = await recordTap(context.env, context.req.param("code"));
  if (result === null) return context.html("<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>" + en.pageUnavailable + "</title><main><h1>" + en.pageUnavailable + "</h1><p lang=\"ur\">" + ur.pageUnavailable + "</p></main></html>", 404);
  if (result.cookie !== null) context.header("Set-Cookie", result.cookie);
  context.header("Cache-Control", "private, no-store");
  return context.redirect(result.location, 302);
});

app.get("/diner-sw.js", () => {
  return new Response('import "/page/service-worker.js";\n', { headers: {
    "Content-Type": "text/javascript; charset=utf-8", "Service-Worker-Allowed": "/", "Cache-Control": "no-cache",
  } });
});

app.get("/r/:slug/service-worker.js", async (context) => {
  const slug = context.req.param("slug");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug)) return context.notFound();
  return new Response('import "/page/service-worker.js";\n', { headers: {
    "Content-Type": "text/javascript; charset=utf-8", "Service-Worker-Allowed": `/r/${slug}`, "Cache-Control": "no-cache",
  } });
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

app.get("/r/:slug", async (context) => {
  const requestUrl = context.req.url;
  const [asset, preloadLink] = await Promise.all([
    context.env.ASSETS.fetch(new Request(new URL("/page/", requestUrl), context.req.raw)),
    // Image preloading is optional. A database or billing lookup failure must
    // not prevent the page shell from loading and displaying its own error UI.
    getDinerImagePreloadLink(context.req.param("slug"), context.env, new URL(requestUrl).origin).catch(() => null),
  ]);
  if (!asset.ok) return context.notFound();
  const headers = new Headers(asset.headers);
  if (preloadLink !== null) headers.set("Link", preloadLink);
  headers.set("Cache-Control", "no-store");
  headers.delete("ETag");
  headers.delete("Last-Modified");
  return new Response(asset.body, { status: asset.status, headers });
});

app.on(["GET", "POST"], "/api/auth/*", (context) => {
  const auth = createAuth(context.env);
  return auth.handler(context.req.raw);
});

app.get("/robots.txt", (context) => {
  const origin = new URL(context.req.url).origin;
  const body = `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /panel\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`;
  return context.text(body, 200, { "Cache-Control": "public, max-age=3600" });
});

app.get("/sitemap.xml", (context) => {
  const origin = new URL(context.req.url).origin;
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${origin}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>\n  <url><loc>${origin}/privacy</loc><changefreq>monthly</changefreq><priority>0.3</priority></url>\n  <url><loc>${origin}/terms</loc><changefreq>monthly</changefreq><priority>0.3</priority></url>\n</urlset>\n`;
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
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

function helpAsset(requestUrl: string, assets: Fetcher): Promise<Response> {
  return assets.fetch(new Request(new URL("/help/index.html", requestUrl)));
}

export default {
  fetch: (request: Request, environment: Env, executionContext: ExecutionContext) =>
    app.fetch(request, environment, executionContext),
  scheduled: (controller: ScheduledController, environment: Env, executionContext: ExecutionContext) => {
    executionContext.waitUntil(Promise.all([
      refreshAccountStatuses(environment.DB, dayKey(new Date(controller.scheduledTime))),
      cleanupTriviaRooms(environment.DB, controller.scheduledTime),
      cleanupPublicRetention(environment.DB, controller.scheduledTime),
      purgeExpiredRestaurants(environment, controller.scheduledTime),
      syncOpenTriviaQuestions(environment.DB).catch((exception: unknown) => { console.warn("tapnosh_trivia_sync_failed", { errorName: exception instanceof Error ? exception.name : "unknown" }); return 0; }),
    ]));
  },
};
