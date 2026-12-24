import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const origin = "https://tapnosh.example";
const listeners = new Map<string, (event: unknown) => void>();
const entries = new Map<string, Response>();
const deletedCaches: string[] = [];
const key = (value: string | Request) => new URL(typeof value === "string" ? value : value.url, origin).href;
const cache = {
  match: async (value: string | Request) => entries.get(key(value))?.clone(),
  put: async (value: string | Request, response: Response) => { entries.set(key(value), response.clone()); },
  delete: async (value: string | Request) => entries.delete(key(value)),
};
const fetchMock = vi.fn<(request: Request) => Promise<Response>>();

beforeAll(async () => {
  vi.stubGlobal("location", { origin });
  vi.stubGlobal("addEventListener", (type: string, listener: (event: unknown) => void) => { listeners.set(type, listener); });
  vi.stubGlobal("caches", { open: async () => cache, keys: async () => ["tapnosh-offline-v3", "tapnosh-offline-v4", "unrelated"], delete: async (name: string) => { deletedCaches.push(name); return true; } });
  vi.stubGlobal("clients", { claim: async () => undefined });
  vi.stubGlobal("fetch", fetchMock);
  await import("../../src/page/service-worker");
});
beforeEach(() => { entries.clear(); deletedCaches.length = 0; fetchMock.mockReset(); });
afterAll(() => { vi.unstubAllGlobals(); });

function dispatch(path: string, init?: RequestInit): Promise<Response> | undefined {
  let response: Promise<Response> | undefined;
  const request = new Request(new URL(path, origin), init);
  listeners.get("fetch")?.({ request, respondWith: (value: Promise<Response>) => { response = value; } });
  return response;
}

describe("diner service worker privacy policy", () => {
  it("caches public read-only data and serves it when disconnected", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ data: { dishes: [] } }));
    const online = await dispatch("/api/public/restaurants/demo/menu");
    expect(online?.ok).toBe(true);
    expect(fetchMock.mock.calls[0]?.[0].credentials).toBe("omit");
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const offline = await dispatch("/api/public/restaurants/demo/menu");
    expect(await offline?.json()).toEqual({ data: { dishes: [] } });
  });

  it("does not intercept private routes, writes or authenticated requests", () => {
    for (const path of ["/api/admin/accounts", "/api/panel/cards", "/admin/", "/panel/", "/api/public/device"]) {
      expect(dispatch(path)).toBeUndefined();
    }
    expect(dispatch("/api/public/restaurants/demo/menu", { method: "POST" })).toBeUndefined();
    expect(dispatch("/api/public/restaurants/demo", { headers: { Authorization: "Bearer test" } })).toBeUndefined();
    expect(dispatch("https://other.example/page/assets/app.js")).toBeUndefined();
  });

  it("never stores cookie-bearing responses and removes stale data after a 404", async () => {
    const path = "/api/public/restaurants/demo/menu";
    fetchMock.mockResolvedValueOnce(new Response("private", { headers: { "Set-Cookie": "session=test" } }));
    await dispatch(path);
    expect(entries.size).toBe(0);
    await cache.put(path, Response.json({ data: "old" }));
    fetchMock.mockResolvedValueOnce(new Response("", { status: 404 }));
    await dispatch(path);
    expect(entries.size).toBe(0);
  });

  it("fetches images with no-store without adding them to CacheStorage", async () => {
    fetchMock.mockResolvedValue(new Response("image", { headers: { "Content-Type": "image/webp" } }));
    for (const path of ["/img/restaurants/test/cover.webp", "/img/editorial/games", "/r/demo/game-assets/sudoku/tile.png", "/r/demo/game-assets/parity/images/introtutorial.psd", "/page/assets/icon.svg", "/api/public/restaurants/demo/wifi.svg"]) {
      const response = await dispatch(path);
      expect(response?.ok).toBe(true);
    }
    expect(entries.size).toBe(0);
    expect(fetchMock.mock.calls.every(([request]) => request.cache === "no-store")).toBe(true);
  });

  it("removes older offline caches during activation", async () => {
    let activation: Promise<unknown> | undefined;
    listeners.get("activate")?.({ waitUntil: (promise: Promise<unknown>) => { activation = promise; } });
    await activation;
    expect(deletedCaches).toEqual(["tapnosh-offline-v3"]);
  });

  it("prepares local game code on first visit without saving manifest images", async () => {
    fetchMock.mockImplementation(async (request) => {
      const url = typeof request === "string" ? request : request.url;
      if (url.includes("app-manifest.json")) return Response.json({ main: { file: "assets/main.js", assets: ["assets/photo.webp"] } });
      if (url.includes("offline-manifest.json")) return Response.json({ files: ["vendor/index.html", "vendor/picture.png"], revision: "one" });
      if (url.includes("/game-art/")) return new Response("<svg/>", { headers: { "Content-Type": "image/svg+xml" } });
      return new Response("code", { headers: { "Content-Type": "text/plain" } });
    });
    const messages: unknown[] = [];
    let preparation: Promise<unknown> | undefined;
    const port = { postMessage: (message: unknown) => { messages.push(message); }, close: () => undefined };
    listeners.get("message")?.({
      data: { type: "PREPARE_OFFLINE_PAGE", configUrl: origin + "/api/public/restaurants/demo", config: { data: { restaurant: { slug: "demo", blocks: [] } } } },
      ports: [port], waitUntil: (promise: Promise<unknown>) => { preparation = promise; },
    });
    await preparation;
    expect(messages).toContainEqual(expect.objectContaining({ type: "OFFLINE_GAMES_READY", completed: 6, total: 6, failed: 0 }));
    expect([...entries.keys()].some((url) => url.endsWith(".png") || url.endsWith(".webp"))).toBe(false);
    expect(fetchMock.mock.calls.some(([request]) => String(request).includes("picture.png") || String(request).includes("photo.webp"))).toBe(false);
    expect([...entries.keys()].some((url) => url.includes("game-assets/vendor/index.html"))).toBe(true);
  });

  it("prepares first-party restaurant images and serves them when disconnected", async () => {
    const logo = origin + "/img/restaurants/restaurant/logo.webp";
    const cover = origin + "/img/restaurants/restaurant/cover.webp";
    fetchMock.mockImplementation(async (request) => {
      const url = typeof request === "string" ? request : request.url;
      if (url.includes("app-manifest.json")) return Response.json({ main: { file: "assets/main.js" } });
      if (url.includes("offline-manifest.json")) return Response.json({ files: [], revision: "one" });
      if (url.includes("/menu")) return Response.json({ data: { dishes: [{ photoUrl480: cover }] } });
      if (url.includes("/img/")) return new Response("photo", { headers: { "Content-Type": "image/webp" } });
      if (url.includes("/game-art/")) return new Response("<svg/>", { headers: { "Content-Type": "image/svg+xml" } });
      return new Response("code");
    });
    let preparation: Promise<unknown> | undefined;
    const messages: unknown[] = [];
    listeners.get("message")?.({
      data: { type: "PREPARE_OFFLINE_PAGE", configUrl: origin + "/api/public/restaurants/demo",
        config: { data: { restaurant: { slug: "demo", blocks: [{ key: "menu", enabled: true }],
          logoUrl: logo, external: "https://i.ytimg.com/vi/example/mqdefault.jpg" } } } },
      ports: [{ postMessage: (message: unknown) => messages.push(message), close: () => undefined }],
      waitUntil: (promise: Promise<unknown>) => { preparation = promise; },
    });
    await preparation;
    expect(messages).toContainEqual(expect.objectContaining({ type: "OFFLINE_GAMES_READY", failed: 0 }));
    expect(entries.has(logo)).toBe(true);
    expect(entries.has(cover)).toBe(true);
    expect([...entries.keys()].some((url) => url.includes("ytimg"))).toBe(false);
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(await (await dispatch(logo))?.text()).toBe("photo");
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(await (await dispatch("/page/game-art/colouring.svg"))?.text()).toBe("<svg/>");
  });
});
