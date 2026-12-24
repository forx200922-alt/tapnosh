import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "block" });

test("diner feature frame aligns with the cover on phones and desktops", async ({ page }) => {
  await page.route("**/api/public/restaurants/feature-audit*", (route) => route.fulfill({
    json: { data: { status: "active", serverFeatures: true, turnstileSiteKey: "test-site-key", restaurant: {
      slug: "feature-audit", name: "Audit Cafe", tagline: null, welcomeMessage: null, address: null,
      logoUrl: null, coverUrl: null, coverUrl2x: null, coverPosition: { x: 0.5, y: 0.5 }, coverZoom: 1,
      theme: { background: "#0E1A2B", button: "#D99A2B", accent: "#F0B54A" }, defaultLanguage: "en",
      googleReviewUrl: null, social: [], contact: {}, hours: null, openStatus: null,
      blocks: ["games", "kids_corner"].map((key) => ({ key, enabled: true })), wifi: null, picMenu: [],
      menuMode: "digital", feedback: null, gamesEnabled: ["snake", "sky-shooter"], truthDareSpicyEnabled: false,
      gamePhotos: [], puzzlePhoto: null, hasActiveDeals: false, tableNumber: null,
    } } },
  }));
  await page.goto("/r/feature-audit");
  const frame = page.locator(".diner-features-scroll");
  await expect(frame).toBeVisible();
  for (const width of [360, 430, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    const cover = await page.locator(".diner-cover").boundingBox();
    const panel = await frame.boundingBox();
    expect(cover).not.toBeNull();
    expect(panel).not.toBeNull();
    expect(Math.abs((cover?.width ?? 0) - (panel?.width ?? 0))).toBeLessThanOrEqual(1);
    expect(await frame.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe("6px");
    expect(await frame.evaluate((el) => getComputedStyle(el).scrollbarWidth)).toBe("none");
    const games = page.locator('[data-feature="games"]');
    expect(await games.evaluate((element) => parseFloat(getComputedStyle(element).minHeight))).toBeGreaterThanOrEqual(64);
  }
});
