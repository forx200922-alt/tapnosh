import { z } from "zod";

const CACHE = "tapnosh-diner-games-v1";
const APP_BASE = "/page/";
const GamePhotosMessageSchema = z.strictObject({ type: z.literal("GAME_PHOTOS"), urls: z.array(z.string().url()).max(12) });
const ManifestSchema = z.record(z.string(), z.object({ file: z.string().min(1), css: z.array(z.string()).optional() }));
const gamePhotos = new Set<string>();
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

worker.addEventListener("message", (event: WorkerMessage) => {
  const parsed = GamePhotosMessageSchema.safeParse(event.data);
  if (!parsed.success) return;
  gamePhotos.clear();
  for (const value of parsed.data.urls) {
    const url = new URL(value, worker.location.origin);
    if (url.origin === worker.location.origin && url.pathname.startsWith("/img/")) gamePhotos.add(url.href);
  }
  event.waitUntil(cachePhotos([...gamePhotos]).finally(() => event.ports[0]?.postMessage({ type: "GAME_PHOTOS_READY" })));
});

worker.addEventListener("install", (event: WorkerLifecycle) => event.waitUntil(precache().then(() => worker.skipWaiting())));
worker.addEventListener("activate", (event: WorkerLifecycle) => event.waitUntil(worker.clients.claim()));
worker.addEventListener("fetch", (event: WorkerFetch) => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("Authorization")) return;
  const url = new URL(request.url);
  if (url.origin !== worker.location.origin || forbidden(url.pathname)) return;
  const allowedPhoto = gamePhotos.has(url.href);
  const allowedAsset = url.pathname.startsWith(`${APP_BASE}assets/`) || url.pathname === APP_BASE;
  if (!allowedAsset && !allowedPhoto) return;
  event.respondWith(caches.open(CACHE).then(async (cache) => {
    const cached = await cache.match(request, { ignoreSearch: false });
    if (cached !== undefined) return cached;
    const response = await fetch(new Request(request, { credentials: "omit" }));
    if (response.ok && !response.headers.has("Set-Cookie")) await cache.put(request, response.clone());
    return response;
  }));
});

async function precache(): Promise<void> {
  const cache = await caches.open(CACHE);
  const response = await fetch(`${APP_BASE}.vite/manifest.json`, { credentials: "omit" });
  if (response.ok && !response.headers.has("Set-Cookie")) {
    const parsed = ManifestSchema.safeParse(await response.json().catch(() => null));
    if (parsed.success) {
      const files = new Set([APP_BASE, ...Object.values(parsed.data).flatMap((entry) => [entry.file, ...(entry.css ?? [])])]);
      await Promise.all([...files].map((path) => cacheOne(cache, path.startsWith("/") ? path : APP_BASE + path)));
    }
  }
}

async function cacheOne(cache: Cache, path: string): Promise<void> {
  if (forbidden(path)) return;
  try {
    const response = await fetch(path, { credentials: "omit" });
    if (response.ok && !response.headers.has("Set-Cookie")) await cache.put(path, response);
  } catch { /* Offline and partial installation are safe. */ }
}

async function cachePhotos(urls: readonly string[]): Promise<void> {
  const cache = await caches.open(CACHE);
  const keys = await cache.keys();
  await Promise.all(keys.filter((request) => new URL(request.url).pathname.startsWith("/img/") && !urls.includes(request.url)).map((request) => cache.delete(request)));
  await Promise.all(urls.map((url) => cacheOne(cache, url)));
}

function forbidden(path: string): boolean {
  return path === "/api" || path.startsWith("/api/") || path === "/admin" || path.startsWith("/admin/") || path === "/panel" || path.startsWith("/panel/");
}
