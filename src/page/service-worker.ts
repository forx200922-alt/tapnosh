import { z } from "zod";
import { ADULT_GAME_KEYS, KIDS_GAME_KEYS, OFFLINE_RESTAURANT_IMAGE_LIMIT } from "../shared/constants";
const CACHE = "tapnosh-offline-v4";
const APP_BASE = "/page/";
const META = "/__tapnosh_offline/";
const GAME_ART = [...ADULT_GAME_KEYS, ...KIDS_GAME_KEYS].map((key) => APP_BASE + "game-art/" + key + ".svg");
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const CARD = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{8}$/u;
const ResourceSchema = z.enum(["menu", "deals", "testimonials", "payment-details"]);
const PrepareSchema = z.strictObject({
  type: z.literal("PREPARE_OFFLINE_PAGE"), configUrl: z.string().url(), config: z.unknown(),
});
const ConfigSchema = z.object({ data: z.object({ restaurant: z.object({
  slug: z.string().regex(SLUG), blocks: z.array(z.object({ key: z.string(), enabled: z.boolean() })), wifi: z.unknown().optional(),
}).passthrough() }).passthrough() });
const ManifestSchema = z.record(z.string(), z.object({ file: z.string().min(1), css: z.array(z.string()).optional(), assets: z.array(z.string()).optional() }));
const GamePath = z.string().min(1).max(500).refine((path) => !path.startsWith("/") && !path.includes("\\") && !path.split("/").some((part) => part === "" || part === "." || part === ".."));
const GameManifestSchema = z.object({ files: z.array(GamePath).max(500), revision: z.string().optional() });
const TargetSchema = z.object({ url: z.string().url() });
const IMAGE_PATH = /\.(?:avif|bmp|gif|ico|jpe?g|png|psd|svg|webp)(?:$|[?#])/iu;
function isImagePath(path: string): boolean { return path.startsWith("/img/") || IMAGE_PATH.test(path); }
function isImageResponse(response: Response): boolean { return response.headers.get("Content-Type")?.toLowerCase().startsWith("image/") ?? false; }

// Only first-party restaurant images supplied by the public page are eligible.
function restaurantImageUrl(value: string): string | null {
  try {
    const url = new URL(value, worker.location.origin);
    return url.origin === worker.location.origin && /^\/img\/restaurants\/[A-Za-z0-9_/-]+\.webp$/u.test(url.pathname)
      && !url.search && !url.hash ? url.href : null;
  } catch { return null; }
}

function collectRestaurantImages(value: unknown, images: Set<string>): void {
  if (typeof value === "string") {
    const url = restaurantImageUrl(value);
    if (url !== null) images.add(url);
  } else if (Array.isArray(value)) {
    for (const item of value) collectRestaurantImages(item, images);
  } else if (value !== null && typeof value === "object") {
    for (const item of Object.values(value)) collectRestaurantImages(item, images);
  }
}

type WorkerMessage = MessageEvent<unknown> & { waitUntil(promise: Promise<unknown>): void };
type WorkerLifecycle = Event & { waitUntil(promise: Promise<unknown>): void };
type WorkerFetch = Event & { request: Request; respondWith(response: Promise<Response>): void };
type WorkerScope = {
  location: { origin: string };
  addEventListener(type: "message", listener: (event: WorkerMessage) => void): void;
  addEventListener(type: "install" | "activate", listener: (event: WorkerLifecycle) => void): void;
  addEventListener(type: "fetch", listener: (event: WorkerFetch) => void): void;
  skipWaiting(): Promise<void>;
  clients: { claim(): Promise<void> };
};
const worker = globalThis as unknown as WorkerScope;

worker.addEventListener("install", (event) => event.waitUntil(worker.skipWaiting()));
worker.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith("tapnosh-offline-") && name !== CACHE) await caches.delete(name);
  await worker.clients.claim();
})()));
worker.addEventListener("message", (event) => {
  const parsed = PrepareSchema.safeParse(event.data);
  if (parsed.success) event.waitUntil(prepare(parsed.data, event.ports[0]));
});
worker.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("Authorization")) return;
  const url = new URL(request.url);
  if (url.origin !== worker.location.origin) return;
  if (GAME_ART.includes(url.pathname)) {
    event.respondWith(gameArt(request));
    return;
  }
  if (isImagePath(url.pathname)) {
    event.respondWith(restaurantImageUrl(url.href) !== null
      ? restaurantImage(request)
      : fetch(new Request(request, { cache: "no-store" })));
    return;
  }
  const restaurant = url.pathname.match(/^\/r\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/u);
  const card = url.pathname.match(/^\/t\/([23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{8})$/u);
  if (request.mode === "navigate" && card?.[1]) {
    event.respondWith(openCard(request, card[1]));
    return;
  }
  if (request.mode === "navigate" && restaurant) {
    event.respondWith(fetch(request).catch(async () => (await (await caches.open(CACHE)).match(APP_BASE)) ?? Response.error()));
    return;
  }
  if (/^\/api\/public\/restaurants\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/(?:menu|deals|testimonials|payment-details|wifi\.svg))?$/u.test(url.pathname)) {
    event.respondWith(networkFirst(request));
    return;
  }
  if (url.pathname.startsWith(APP_BASE + "assets/") || url.pathname.startsWith(APP_BASE + "games/") ||
      /^\/r\/[a-z0-9]+(?:-[a-z0-9]+)*\/game-assets\//u.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});

async function gameArt(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(new Request(request, { cache: "no-store" }));
    if (response.ok && !response.headers.has("Set-Cookie") && response.headers.get("Content-Type")?.includes("image/svg+xml")) {
      await cache.put(request.url, response.clone());
    }
    return response;
  } catch { return (await cache.match(request.url)) ?? Response.error(); }
}

async function restaurantImage(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(new Request(request, { cache: "no-store" }));
    if (response.status === 404) await cache.delete(request.url);
    if (response.status >= 500) return (await cache.match(request.url)) ?? response;
    return response;
  } catch {
    return (await cache.match(request.url)) ?? Response.error();
  }
}

async function openCard(request: Request, code: string): Promise<Response> {
  try { return await fetch(request); }
  catch {
    const cache = await caches.open(CACHE);
    const stored = await cache.match(META + "card/" + code);
    const target = TargetSchema.safeParse(await stored?.json().catch(() => null));
    if (!target.success) return Response.error();
    const url = new URL(target.data.url);
    if (url.origin !== worker.location.origin || !/^\/r\/[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(url.pathname) || url.searchParams.get("c") !== code) return Response.error();
    return Response.redirect(url.href, 302);
  }
}

async function networkFirst(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(new Request(request, { credentials: "omit" }));
    if (response.ok && !response.headers.has("Set-Cookie") && !isImageResponse(response)) await cache.put(request.url, response.clone());
    else if (response.status >= 400 && response.status < 500) await cache.delete(request.url);
    return response;
  } catch { return (await cache.match(request.url)) ?? Response.error(); }
}

async function cacheFirst(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request.url);
  if (saved) return saved;
  const response = await fetch(new Request(request, { credentials: "omit" }));
  if (response.ok && !response.headers.has("Set-Cookie") && !isImageResponse(response)) await cache.put(request.url, response.clone());
  return response;
}

async function store(cache: Cache, path: string, refresh = false): Promise<boolean> {
  try {
    const url = new URL(path, worker.location.origin);
    if (url.origin !== worker.location.origin || isImagePath(url.pathname)) return false;
    if (!refresh && await cache.match(url.href)) return true;
    const response = await fetch(new Request(url.href, { credentials: "omit", cache: "no-cache" }));
    if (!response.ok || response.headers.has("Set-Cookie") || isImageResponse(response)) return false;
    await cache.put(url.href, response);
    return true;
  } catch { return false; }
}

async function prepare(message: z.infer<typeof PrepareSchema>, port: MessagePort | undefined): Promise<void> {
  if (!port) return;
  try {
    const config = ConfigSchema.parse(message.config);
    const images = new Set<string>();
    collectRestaurantImages(config.data.restaurant, images);
    const slug = config.data.restaurant.slug;
    const configUrl = new URL(message.configUrl);
    if (configUrl.origin !== worker.location.origin || configUrl.pathname !== "/api/public/restaurants/" + slug) throw new Error();
    const cache = await caches.open(CACHE);
    await cache.put(configUrl.href, new Response(JSON.stringify(config), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }));
    const code = configUrl.searchParams.get("c");
    if (code && CARD.test(code)) {
      const target = new URL("/r/" + slug, worker.location.origin);
      target.search = configUrl.search;
      await cache.put(META + "card/" + code, new Response(JSON.stringify({ url: target.href }), { headers: { "Content-Type": "application/json" } }));
    }
    const [viteResponse, gameResponse] = await Promise.all([
      fetch(APP_BASE + "app-manifest.json", { credentials: "omit", cache: "no-cache" }),
      fetch(APP_BASE + "games/offline-manifest.json", { credentials: "omit", cache: "no-cache" }),
    ]);
    if (!viteResponse.ok || !gameResponse.ok) throw new Error();
    const vite = ManifestSchema.parse(await viteResponse.json());
    const games = GameManifestSchema.parse(await gameResponse.json());
    const revisionKey = META + "revision/" + slug;
    const previous = await cache.match(revisionKey);
    const oldRevision = previous ? await previous.text() : "";
    const refreshGames = !games.revision || oldRevision !== games.revision;
    const paths = new Map<string, boolean>();
    const add = (path: string, refresh = false) => { if (!isImagePath(new URL(path, worker.location.origin).pathname)) paths.set(path, refresh || paths.get(path) === true); };
    add(APP_BASE, true);
    add(APP_BASE + "games/offline-manifest.json", true);
    for (const entry of Object.values(vite)) for (const path of [entry.file, ...(entry.css ?? []), ...(entry.assets ?? [])]) add(path.startsWith("/") ? path : APP_BASE + path);
    for (const path of games.files) {
      const url = "/r/" + slug + "/game-assets/" + path;
      add(url, refreshGames);
      if (path.endsWith("/index.html")) { add(url + "?lang=en", refreshGames); add(url + "?lang=ur", refreshGames); }
    }
    let failed = 0;
    const artResults = await Promise.all(GAME_ART.map(async (path) => {
      try {
        const response = await gameArt(new Request(new URL(path, worker.location.origin)));
        return response.ok && response.headers.get("Content-Type")?.includes("image/svg+xml") === true;
      }
      catch { return false; }
    }));
    failed += artResults.filter((ok) => !ok).length;
    const blocks = new Set(config.data.restaurant.blocks.filter((block) => block.enabled).map((block) => block.key));
    const resources = [
      ["menu", "menu"], ["deals", "deals"], ["testimonials", "testimonials"], ["payment_details", "payment-details"],
    ] as const;
    for (const [block, resource] of resources) {
      if (!blocks.has(block)) continue;
      const key = ResourceSchema.parse(resource);
      const url = "/api/public/restaurants/" + slug + "/" + key;
      try {
        const response = await fetch(url, { credentials: "omit", cache: "no-store" });
        if (!response.ok || response.headers.has("Set-Cookie")) { failed++; continue; }
        if (resource !== "payment-details") collectRestaurantImages(await response.clone().json(), images);
        await cache.put(url, response);
      } catch { failed++; }
    }
    const imageUrls = [...images];
    if (imageUrls.length > OFFLINE_RESTAURANT_IMAGE_LIMIT) failed++;
    for (let offset = 0; offset < Math.min(imageUrls.length, OFFLINE_RESTAURANT_IMAGE_LIMIT); offset += 4) {
      const results = await Promise.all(imageUrls.slice(offset, offset + 4).map(async (url) => {
        try {
          if (await cache.match(url)) return true;
          const response = await fetch(url, { credentials: "omit", cache: "no-store" });
          if (!response.ok || response.headers.has("Set-Cookie") || !isImageResponse(response)) return false;
          await cache.put(url, response);
          return true;
        } catch { return false; }
      }));
      failed += results.filter((ok) => !ok).length;
    }
    const targets = [...paths];
    let completed = 0;
    for (let offset = 0; offset < targets.length; offset += 8) {
      const batch = targets.slice(offset, offset + 8);
      const results = await Promise.all(batch.map(([path, refresh]) => store(cache, path, refresh)));
      completed += batch.length;
      failed += results.filter((ok) => !ok).length;
      port.postMessage({ type: "OFFLINE_GAMES_PROGRESS", completed, total: targets.length });
    }
    if (failed === 0 && games.revision) await cache.put(revisionKey, new Response(games.revision));
    port.postMessage({ type: "OFFLINE_GAMES_READY", completed, total: targets.length, failed });
  } catch { port.postMessage({ type: "OFFLINE_GAMES_ERROR" }); }
  finally { port.close(); }
}
