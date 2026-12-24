import { expect, test } from "@playwright/test";

test("local game boards open after first visit without a connection", async ({ page, context }) => {
  test.setTimeout(240_000);
  await page.route("**/api/public/restaurants/offline-audit*", (route) => route.fulfill({
    json: { data: { status: "active", serverFeatures: true, turnstileSiteKey: "test-site-key", restaurant: {
      slug: "offline-audit", name: "Audit Cafe", tagline: null, welcomeMessage: null, address: null,
      logoUrl: null, coverUrl: null, coverUrl2x: null, coverPosition: { x: 0.5, y: 0.5 }, coverZoom: 1,
      theme: { background: "#0E1A2B", button: "#D99A2B", accent: "#F0B54A" }, defaultLanguage: "en",
      googleReviewUrl: null, social: [], contact: {}, hours: null, openStatus: null,
      blocks: ["games", "kids_corner"].map((key) => ({ key, enabled: true })), wifi: null, picMenu: [],
      menuMode: "digital", feedback: null, gamesEnabled: ["tile-merge", "maze-3d", "parity", "sudoku", "prism", "zop", "asteroids"],
      truthDareSpicyEnabled: false, gamePhotos: [], puzzlePhoto: null, hasActiveDeals: false, tableNumber: null,
    } } },
  }));
  await page.goto("/r/offline-audit");
  await expect(page.getByText(/This page and games are ready|Some offline files could not be saved/)).toBeVisible({ timeout: 180_000 });
  if (await page.getByRole("alert").isVisible()) {
    const diagnostic = await page.evaluate(async () => {
      const cache = await caches.open("tapnosh-offline-v4");
      const stored = new Set((await cache.keys()).map((request) => new URL(request.url).pathname));
      const vite = await (await fetch("/page/.vite/manifest.json")).json() as Record<string, { file: string; css?: string[]; assets?: string[] }>;
      const games = await (await fetch("/page/games/offline-manifest.json")).json() as { files: string[] };
      const paths = ["/page/", ...Object.values(vite).flatMap((entry) => [entry.file, ...(entry.css ?? []), ...(entry.assets ?? [])]).map((path) => "/page/" + path), ...games.files.map((path) => "/r/offline-audit/game-assets/" + path)];
      return paths.filter((path) => !/\.(avif|bmp|gif|ico|jpe?g|png|psd|svg|webp)$/i.test(path) && !stored.has(path));
    });
    expect(diagnostic).toEqual([]);
    throw new Error("Offline preparation reported a failure despite all base files being cached");
  }
  await context.setOffline(true);
  for (const [title, view] of [
    ["2048", "games"], ["Astray 3D Maze", "games"], ["Parity", "games"], ["Sudoku", "games"],
    ["Prism", "games"], ["Zop", "games"], ["Asteroids", "games"], ["Sliding Puzzle", "kids"],
    ["Memory Match", "kids"], ["Colouring", "kids"],
  ] as const) {
    await page.evaluate((hash) => { location.hash = hash; }, view);
    await page.getByRole("button", { name: title, exact: true }).click();
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.locator(".game-active-wrap")).toBeVisible();
    await expect(page.locator(".game-active-wrap").locator("button, canvas, iframe").first()).toBeVisible();
    await page.locator(".game-topbar").getByRole("button", { name: "Home" }).click();
  }
  const cachedImages = await page.evaluate(async () => {
    const names = await caches.keys();
    const keys = await Promise.all(names.map(async (name) => (await (await caches.open(name)).keys()).map((request) => new URL(request.url).pathname)));
    return keys.flat().filter((path) => /\.(svg|png|jpg|jpeg|webp|gif|ico|psd)$/i.test(path) || path.startsWith("/img/"));
  });
  expect(cachedImages).toEqual([]);
});
