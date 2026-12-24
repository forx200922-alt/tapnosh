import { expect, test, type Page } from "@playwright/test";
const games = [
  ["snake", "Snake", ".arcade-canvas"], ["sky-shooter", "Sky Shooter", ".shooter-canvas"], ["block-drop", "Block Drop", ".block-board"], ["truth-dare", "Truth or Dare", ".truth-dare"],
  ["colouring", "Colouring", ".colouring-studio"], ["memory-match", "Memory Match", ".memory-grid"], ["sliding-puzzle", "Sliding Puzzle", ".puzzle-game"], ["doodle-pad", "Doodle Pad", ".doodle-canvas"],
] as const;
const config = { data: { status: "active", serverFeatures: true, turnstileSiteKey: "test-site-key", restaurant: {
  slug: "phase-four", name: "Phase Four Diner", tagline: null, welcomeMessage: null, address: null, logoUrl: null, coverUrl: null, coverUrl2x: null, coverPosition: { x: 0.5, y: 0.5 }, coverZoom: 1,
  theme: { background: "#0E1A2B", button: "#D99A2B", accent: "#F0B54A" }, defaultLanguage: "en", googleReviewUrl: null, social: [], contact: { map_url: "https://maps.google.com" }, hours: null, openStatus: null,
  blocks: [{ key: "games", enabled: true }, { key: "kids_corner", enabled: true }], wifi: null, picMenu: [], menuMode: "digital", feedback: null,
  gamesEnabled: ["snake", "sky-shooter", "block-drop", "truth-dare"], truthDareSpicyEnabled: false, gamePhotos: [], puzzlePhoto: null, hasActiveDeals: false, tableNumber: null,
} } };
async function mockPublicApi(page: Page, events: Array<Record<string, unknown>>) {
  await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", (route) => route.fulfill({ status: 200, contentType: "text/javascript", body: `window.turnstile = { render: (_element, options) => { window.__tapnoshTurnstileOptions = options; queueMicrotask(() => options.callback("test-turnstile-token")); return "test-widget"; }, execute: () => {}, remove: () => {} };` }));
  await page.route("**/api/public/**", async (route) => {
    const request = route.request();
    if (request.url().endsWith("/api/public/heart-device")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: { token: "abcdefghijklmnopqrstuv" } }) });
    if (new URL(request.url()).pathname.endsWith("/cartoons")) return route.fulfill({ json: { data: [] } });
    if (request.url().includes("/api/public/restaurants/")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(config) });
    if (request.url().endsWith("/api/public/events")) { events.push(JSON.parse(request.postData() ?? "{}") as Record<string, unknown>); return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ data: { recorded: true } }) }); }
    return route.fulfill({ status: 404, body: "{}" });
  });
}

test("Kids' Corner shows artwork immediately and opens games with one tap", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockPublicApi(page, []);
  await page.goto("/r/phase-four#kids");
  const tiles = page.locator(".game-tile");
  await expect(tiles).toHaveCount(4);
  for (const tile of await tiles.all()) {
    const image = tile.locator("img");
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
  }
  await page.getByRole("button", { name: "Colouring" }).click();
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeVisible();
});

test("restaurant home scrolls only its feature panel", async ({ page }, testInfo) => {
  await mockPublicApi(page, []);
  await page.route("**/api/public/restaurants/phase-four*", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ data: { ...config.data, restaurant: { ...config.data.restaurant,
      blocks: ["menu", "wifi", "deals", "games", "kids_corner", "table_trivia", "daily_spin", "daily_challenge", "testimonials", "split_bill", "feedback"].map((key) => ({ key, enabled: true })),
    } } }),
  }));
  await page.goto("/r/phase-four?c=ABCD1234");
  for (const viewport of [{ width: 390, height: 844 }, { width: 1024, height: 768 }]) {
    await page.setViewportSize(viewport);
    const panel = page.locator(".diner-features-scroll");
    const header = page.locator(".diner-brand-row");
    await expect(panel).toBeVisible();
    await panel.evaluate((element) => { element.scrollTop = 0; });
    await page.screenshot({ path: testInfo.outputPath(`restaurant-${viewport.width}.png`), animations: "disabled" });
    const before = await header.boundingBox();
    expect(await panel.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
    await panel.evaluate((element) => { element.scrollTop = element.scrollHeight; });
    expect(await panel.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    expect(await header.boundingBox()).toEqual(before);
    expect(await page.evaluate(() => ({ top: window.scrollY, height: document.documentElement.scrollHeight, viewport: window.innerHeight }))).toEqual({ top: 0, height: viewport.height, viewport: viewport.height });
  }
});

test("public write token requests use deferred Turnstile execution", async ({ page }) => {
  const events: Array<Record<string, unknown>> = [];
  await mockPublicApi(page, events);
  await page.goto("/r/phase-four?c=ABCD1234");
  await expect(page.locator(".feature-section")).toBeVisible();
  const getOptions = () => page.evaluate(() => (window as Window & { __tapnoshTurnstileOptions?: { execution?: string; appearance?: string; size?: string } }).__tapnoshTurnstileOptions);
  await expect.poll(getOptions).toMatchObject({ execution: "execute", appearance: "execute" });
  expect((await getOptions())?.size).toBeUndefined();
});

test("game views start and pause on a phone viewport", async ({ page }) => {
  const events: Array<Record<string, unknown>> = [];
  const observedApi: string[] = [];
  page.on("request", (request) => { if (new URL(request.url()).pathname.startsWith("/api/")) observedApi.push(new URL(request.url()).pathname); });
  await mockPublicApi(page, events);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/r/phase-four?c=ABCD1234");
  await expect(page.locator(".feature-section")).toBeVisible();
  await expect(page.getByText("This page and games are ready for offline use on this device.")).toBeVisible({ timeout: 120_000 });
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
    await page.locator(".game-topbar").getByRole("button", { name: "Home" }).click();
  }
  await expect.poll(() => events.filter((event) => event.type === "game_play").length).toBe(7);
  const gameEvents = events.filter((event) => event.type === "game_play");
  expect(gameEvents).toHaveLength(7);
  expect(gameEvents.map((event) => event.meta)).toEqual(games.filter(([game]) => game !== "colouring").map(([game]) => ({ game })));
  expect(observedApi.slice(3).filter((path) => !path.endsWith("/cartoons"))).toEqual(Array(7).fill("/api/public/events"));
});

test("local game chunks remain playable offline after the first load", async ({ page, context }) => {
  test.setTimeout(180_000);
  const events: Array<Record<string, unknown>> = [];
  const missingPuzzleAssets: string[] = [];
  await mockPublicApi(page, events);
  page.on("response", (response) => {
    const path = new URL(response.url()).pathname;
    if (path.startsWith("/r/phase-four/game-assets/webpuzzle/") && response.status() >= 400) missingPuzzleAssets.push(path);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/r/phase-four?c=ABCD1234");
  await expect(page.locator(".feature-section")).toBeVisible();
  await expect(page.getByText("This page and games are ready for offline use on this device.")).toBeVisible({ timeout: 120_000 });
  await page.evaluate(() => { location.hash = "kids"; });
  await page.getByRole("button", { name: "Sliding Puzzle" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.locator(".puzzle-game")).toBeVisible();
  await expect(page.locator(".puzzle-game iframe")).toHaveCount(0);
  await page.getByRole("button", { name: "Peek" }).click();
  await page.locator(".game-topbar").getByRole("button", { name: "Home" }).click();
  await context.setOffline(true);
  for (const [key, title, selector] of games) {
    const kids = ["colouring", "memory-match", "sliding-puzzle", "doodle-pad"].includes(key);
    await page.evaluate((view) => { location.hash = view; }, kids ? "kids" : "games");
    await page.getByRole("button", { name: title }).click();
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.locator(selector)).toBeVisible();
    if (key === "colouring") {
      await page.getByRole("button", { name: /Fish/ }).click();
      const region = page.getByRole("button", { name: "Colouring region 1" });
      await expect(region).toBeVisible();
      await region.click();
      await expect(region).toHaveAttribute("fill", "#D94A4A");
    }
    if (key === "sliding-puzzle") {
      await expect(page.locator(".puzzle-game iframe")).toHaveCount(0);
      await page.getByRole("button", { name: "Peek" }).click();
    }
    if (key === "truth-dare") {
      await page.getByRole("button", { name: "Draw a card" }).click();
      await expect(page.locator(".prompt-card")).toBeVisible();
    }
    await page.locator(".game-topbar").getByRole("button", { name: "Home" }).click();
  }
  expect(missingPuzzleAssets).toEqual([]);
  await context.setOffline(false);
});

test("Kids' Memory and Truth or Dare play without external game frames", async ({ page }) => {
  test.setTimeout(120_000);
  const events: Array<Record<string, unknown>> = [];
  const externalGameRequests: string[] = [];
  await mockPublicApi(page, events);
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (["h5p.org", "itch.io", "html-classic.itch.zone"].includes(url.hostname)) externalGameRequests.push(request.url());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/r/phase-four?c=ABCD1234");
  await expect(page.locator(".feature-section")).toBeVisible();
  await page.evaluate(() => { location.hash = "kids"; });
  await page.getByRole("button", { name: "Memory Match" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.locator(".memory-card")).toHaveCount(12);
  await page.locator(".memory-card").first().click();
  await expect(page.locator(".memory-card").first()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "4 pairs" }).click();
  await expect(page.locator(".memory-card")).toHaveCount(8);
  await page.getByRole("button", { name: "8 pairs" }).click();
  await expect(page.locator(".memory-card")).toHaveCount(16);
  await expect(page.locator("iframe.external-game-frame")).toHaveCount(0);
  await page.locator(".game-topbar").getByRole("button", { name: "Home" }).click();
  await page.evaluate(() => { location.hash = "games"; });
  await page.getByRole("button", { name: "Truth or Dare" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.locator(".truth-dare")).toBeVisible();
  await page.getByRole("button", { name: "Draw a card" }).click();
  await expect(page.locator(".prompt-card")).toBeVisible();
  await expect(page.locator("iframe.external-game-frame")).toHaveCount(0);
  expect(externalGameRequests).toEqual([]);
});

test("prepared local games and the diner page reopen offline", async ({ page, context }) => {
  test.setTimeout(120_000);
  const events: Array<Record<string, unknown>> = [];
  await mockPublicApi(page, events);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/r/phase-four?c=ABCD1234");
  await expect(page.locator(".feature-section")).toBeVisible();
  await expect(page.getByText("This page and games are ready for offline use on this device.")).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText("This page and games are ready for offline use on this device.")).toBeVisible({ timeout: 120_000 });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Phase Four Diner" })).toBeVisible();
  await page.evaluate(() => { location.hash = "kids"; });
  await expect(page.getByRole("heading", { name: "Kids' Corner" })).toBeVisible();
  await page.evaluate(() => { location.hash = "kids"; });
  await page.getByRole("button", { name: "Memory Match" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.locator(".memory-grid")).toBeVisible();
  await expect(page.locator(".memory-card")).toHaveCount(12);
  await expect(page.locator("iframe.external-game-frame")).toHaveCount(0);
  await page.locator(".game-topbar").getByRole("button", { name: "Home" }).click();
  await page.evaluate(() => { location.hash = "kids"; });
  await page.getByRole("button", { name: "Sliding Puzzle" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.locator(".puzzle-game")).toBeVisible();
  await page.getByRole("button", { name: "Peek" }).click();
  await context.setOffline(false);
});

test("offline number practice loads after disconnect and stays outside server scoring", async ({ page, context }) => {
  test.setTimeout(180_000);
  const events: Array<Record<string, unknown>> = [];
  const triviaWrites: string[] = [];
  await mockPublicApi(page, events);
  page.on("request", (request) => {
    if (request.method() !== "GET" && new URL(request.url()).pathname.includes("/trivia/")) triviaWrites.push(new URL(request.url()).pathname);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/r/phase-four?c=ABCD1234");
  await expect(page.locator(".feature-section")).toBeVisible();
  await expect(page.getByText("This page and games are ready for offline use on this device.")).toBeVisible({ timeout: 120_000 });
  await context.setOffline(true);
  await page.evaluate(() => { location.hash = "trivia"; });
  await page.getByRole("button", { name: "Offline number practice" }).click();
  for (let index = 0; index < 10; index += 1) {
    await expect(page.locator(".trivia-question")).toContainText("Offline practice");
    await page.locator(".trivia-option").first().click();
    await page.getByRole("button", { name: index === 9 ? "Submit answers" : "Next" }).click();
  }
  await expect(page.getByText("Local practice score; not submitted or ranked.")).toBeVisible();
  expect(triviaWrites).toEqual([]);
  await context.setOffline(false);
});

test("the adapted Webpuzzle source archive is served with the game", async ({ request }) => {
  const response = await request.get("/r/phase-four/game-assets/webpuzzle/source.tar.gz");
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toContain("application/gzip");
  expect((await response.body()).byteLength).toBeGreaterThan(10_000);
});

test("colouring uses local pictures and stores work on this device", async ({ page, context }) => {
  const events: Array<Record<string, unknown>> = [];
  const outsideRequests: string[] = [];
  page.on("request", (request) => { if (new URL(request.url()).hostname.endsWith("itch.io")) outsideRequests.push(request.url()); });
  await mockPublicApi(page, events);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/r/phase-four?c=ABCD1234");
  await expect(page.locator(".feature-section")).toBeVisible();
  await page.evaluate(() => { location.hash = "kids"; });
  await page.getByRole("button", { name: "Colouring" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.locator(".colouring-picture")).toHaveCount(16);
  await page.getByRole("button", { name: /Fish/ }).click();
  const region = page.getByRole("button", { name: "Colouring region 1" });
  await expect(region).toBeVisible();
  await region.click();
  await expect(region).toHaveAttribute("fill", "#D94A4A");
  await page.getByRole("button", { name: "Select colour 2", exact: true }).click();
  await page.getByRole("button", { name: "Colouring region 2" }).click();
  await expect(page.getByRole("button", { name: "Colouring region 2" })).toHaveAttribute("fill", "#E88535");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Colouring region 2" })).toHaveAttribute("fill", "#ffffff");
  await context.setOffline(false);
  expect(outsideRequests).toEqual([]);
  expect(events.some((event) => event.type === "game_play" && (event.meta as { game?: string }).game === "colouring")).toBe(false);
});

test("the Snake, Sky Shooter, and Doodle Pad games run locally in the diner", async ({ page }) => {
  const events: Array<Record<string, unknown>> = [];
  const outsideRequests: string[] = [];
  page.on("request", (request) => { if (new URL(request.url()).hostname.endsWith("itch.io")) outsideRequests.push(request.url()); });
  await mockPublicApi(page, events);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/r/phase-four?c=ABCD1234");
  await expect(page.locator(".feature-section")).toBeVisible();
  const provided = [
    { key: "snake", view: "games", title: "Snake", selector: ".arcade-canvas" },
    { key: "sky-shooter", view: "games", title: "Sky Shooter", selector: ".shooter-canvas" },
    { key: "doodle-pad", view: "kids", title: "Doodle Pad", selector: ".doodle-canvas" },
  ] as const;
  for (const game of provided) {
    await page.evaluate((view) => { location.hash = view; }, game.view);
    await page.getByRole("button", { name: game.title }).click();
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.locator(game.selector)).toBeVisible();
    await expect(page.locator("iframe.itch-game-frame")).toHaveCount(0);
    await page.locator(".game-topbar").getByRole("button", { name: "Home" }).click();
  }
  await expect.poll(() => events.filter((event) => event.type === "game_play").length).toBe(3);
  expect(outsideRequests).toEqual([]);
});


test("first online visit prepares NFC navigation, digital menu and games without Save", async ({ page, context }) => {
  test.setTimeout(180_000);
  await mockPublicApi(page, []);
  await page.route("**/api/public/restaurants/phase-four?*", (route) => route.fulfill({ json: {
    data: { ...config.data, restaurant: { ...config.data.restaurant, tableNumber: 1,
      blocks: [{ key: "menu", enabled: true }, ...config.data.restaurant.blocks] } },
  } }));
  await context.route("**/api/public/restaurants/phase-four/menu", (route) => route.fulfill({ json: { data: {
    categories: [{ id: "cat", nameEn: "Meals", nameRu: "Khana", sort: 0 }],
    dishes: [{ id: "dish", categoryId: "cat", nameEn: "Rice bowl", nameRu: "Chawal", descriptionEn: "Rice", descriptionRu: "Chawal", priceRs: 300, photoUrl480: null, photoUrl960: null, tags: [], bestSeller: false, available: true, sort: 0, heartCount: 0 }], mostLovedIds: [],
  } } }));
  await page.goto("/r/phase-four?t=1&c=ABCD2345");
  await expect(page.getByText("This page and games are ready for offline use on this device.")).toBeVisible({ timeout: 120_000 });
  await context.setOffline(true);
  await page.goto("/t/ABCD2345");
  await expect(page.getByRole("heading", { name: "Phase Four Diner" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/r/phase-four");
  await page.evaluate(() => { location.hash = "menu"; });
  await expect(page.getByText("Rice bowl", { exact: true })).toBeVisible();
  await page.evaluate(() => { location.hash = "kids"; });
  await page.getByRole("button", { name: "Memory Match" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.locator(".memory-card")).toHaveCount(12);
});
