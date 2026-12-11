import { expect, test, type Page } from "@playwright/test";
const games = [
  ["snake", "Snake", ".snake-board"], ["sky-shooter", "Sky Shooter", ".shooter-canvas"], ["block-drop", "Block Drop", ".block-board"], ["truth-dare", "Truth and Dare", ".truth-dare"],
  ["colouring", "Colouring", ".coloring-board"], ["memory-match", "Memory Match", ".memory-grid"], ["sliding-puzzle", "Sliding Puzzle", ".puzzle-grid"], ["doodle-pad", "Doodle Pad", ".doodle-canvas"],
] as const;
const config = { data: { status: "active", serverFeatures: true, turnstileSiteKey: "test-site-key", restaurant: {
  slug: "phase-four", name: "Phase Four Diner", tagline: null, welcomeMessage: null, address: null, logoUrl: null, coverUrl: null, coverUrl2x: null, coverPosition: { x: 0.5, y: 0.5 },
  theme: { background: "#0E1A2B", button: "#D99A2B", accent: "#F0B54A" }, defaultLanguage: "en", googleReviewUrl: null, social: [], contact: { map_url: "https://maps.google.com" }, hours: null, openStatus: null,
  blocks: [{ key: "games", enabled: true }, { key: "kids_corner", enabled: true }], wifi: null, picMenu: [], feedback: null,
  gamesEnabled: ["snake", "sky-shooter", "block-drop", "truth-dare"], gamePhotos: [], puzzlePhoto: null, hasActiveDeals: false, tableNumber: null,
} } };
async function mockPublicApi(page: Page, events: Array<Record<string, unknown>>) {
  await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", (route) => route.fulfill({ status: 200, contentType: "text/javascript", body: `window.turnstile = { render: (_element, options) => { queueMicrotask(() => options.callback("test-turnstile-token")); return "test-widget"; }, execute: () => {}, remove: () => {} };` }));
  await page.route("**/api/public/**", async (route) => {
    const request = route.request();
    if (request.url().endsWith("/api/public/device")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: { token: "abcdefghijklmnopqrstuv" } }) });
    if (request.url().includes("/api/public/restaurants/")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(config) });
    if (request.url().endsWith("/api/public/events")) { events.push(JSON.parse(request.postData() ?? "{}") as Record<string, unknown>); return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ data: { recorded: true } }) }); }
    return route.fulfill({ status: 404, body: "{}" });
  });
}

test("each game starts, pauses, and emits one game-name event on a phone viewport", async ({ page }) => {
  const events: Array<Record<string, unknown>> = [];
  const observedApi: string[] = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname.startsWith("/api/")) observedApi.push(new URL(request.url()).pathname); });
  await mockPublicApi(page, events);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/r/phase-four?c=ABCD1234");
  await expect(page.locator(".feature-section")).toBeVisible();
  await page.evaluate(() => new Promise<void>((resolve) => { void navigator.serviceWorker?.ready.then(() => { if (navigator.serviceWorker.controller) resolve(); else navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true }); }); if (!("serviceWorker" in navigator)) resolve(); }));
  await page.evaluate(() => { location.hash = "games"; });
  for (const [key, title, selector] of games) {
    const kids = ["colouring", "memory-match", "sliding-puzzle", "doodle-pad"].includes(key);
    if (kids) await page.evaluate(() => { location.hash = "kids"; });
    else await page.evaluate(() => { location.hash = "games"; });
    await page.getByRole("button", { name: title }).click();
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.locator(selector)).toBeVisible();
    await expect(page.getByRole("button", { name: "Sound: Off" })).toBeVisible();
    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.locator(".game-pause-overlay").getByRole("button", { name: "Resume" })).toBeVisible();
    await page.locator(".game-pause-overlay").getByRole("button", { name: "Resume" }).click();
    await page.getByRole("button", { name: "Home" }).click();
  }
  await expect.poll(() => events.filter((event) => event.type === "game_play").length).toBe(8);
  const gameEvents = events.filter((event) => event.type === "game_play");
  expect(gameEvents).toHaveLength(8);
  expect(gameEvents.map((event) => event.meta)).toEqual(games.map(([game]) => ({ game })));
  expect(observedApi.slice(3)).toEqual(Array(8).fill("/api/public/events"));
});

test("all game chunks and art remain playable offline after the first load", async ({ page, context }) => {
  const events: Array<Record<string, unknown>> = [];
  await mockPublicApi(page, events);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/r/phase-four?c=ABCD1234");
  await expect(page.locator(".feature-section")).toBeVisible();
  await page.evaluate(() => new Promise<void>((resolve) => { void navigator.serviceWorker?.ready.then(() => { if (navigator.serviceWorker.controller) resolve(); else navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true }); }); if (!("serviceWorker" in navigator)) resolve(); }));
  await context.setOffline(true);
  for (const [key, title, selector] of games) {
    const kids = ["colouring", "memory-match", "sliding-puzzle", "doodle-pad"].includes(key);
    await page.evaluate((view) => { location.hash = view; }, kids ? "kids" : "games");
    await page.getByRole("button", { name: title }).click();
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.locator(selector)).toBeVisible();
    await page.getByRole("button", { name: "Home" }).click();
  }
  await context.setOffline(false);
});
