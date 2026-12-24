import { expect, test, type Page } from "@playwright/test";

const TURNSTILE_STUB = `window.turnstile = { render: (_element, options) => { queueMicrotask(() => options.callback("test-turnstile-token")); return "test-widget"; }, execute: () => {}, remove: () => {} };`;

async function mockDinerConfig(page: Page, payload: Record<string, unknown>) {
  await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", (route) =>
    route.fulfill({ status: 200, contentType: "text/javascript", body: TURNSTILE_STUB }),
  );
  await page.route("**/api/public/**", async (route) => {
    const url = route.request().url();
    if (url.endsWith("/api/public/device")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: { token: "abcdefghijklmnopqrstuv" } }) });
    }
    if (url.includes("/api/public/restaurants/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: payload }) });
    }
    if (url.endsWith("/api/public/events")) {
      return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ data: { recorded: true } }) });
    }
    return route.fulfill({ status: 404, body: "{}" });
  });
}

test("diner home passes phone layout, touch-target, focus-ring, i18n, privacy and XSS checks", async ({ page }) => {
  await mockDinerConfig(page, {
    status: "active",
    serverFeatures: true,
    turnstileSiteKey: "test-site-key",
    restaurant: {
      slug: "phase-seven",
      name: "Karachi Grill <script>window.__xss=1</script>",
      tagline: "Fresh off the coals",
      welcomeMessage: "Welcome to our table",
      address: "Clifton Block 5",
      logoUrl: null,
      coverUrl: null,
      coverUrl2x: null,
      coverPosition: { x: 0.5, y: 0.5 },
      coverZoom: 1,
      theme: { background: "#0E1A2B", button: "#D99A2B", accent: "#F0B54A" },
      defaultLanguage: "en",
      googleReviewUrl: "https://g.page/r/example/review",
      social: [{ platform: "instagram", url: "https://instagram.com/tapnosh" }],
      contact: { phone: "+923001234567", whatsapp: "+923001234567", map_url: "https://maps.google.com" },
      hours: null,
      openStatus: { open: true, closesAt: "11:00 PM" },
      blocks: [
        { key: "google_review", enabled: true },
        { key: "wifi", enabled: true },
      ],
      wifi: { name: "KarachiGrill", password: "secret-password" },
      picMenu: [],
      menuMode: "digital",
      feedback: null,
      gamesEnabled: [],
      gamePhotos: [],
      puzzlePhoto: null,
      hasActiveDeals: false,
      tableNumber: 5,
    },
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/r/phase-seven");

  await expect(page.locator(".restaurant-heading h1")).toContainText("Karachi Grill <script>window.__xss=1</script>");
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss ?? 0)).toBe(0);

  // No horizontal overflow on 390px phone viewport
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(overflow).toBe(true);

  // Primary interactive targets meet the 44px minimum height
  const targetHeights = await page.evaluate(() => {
    const elements = [...document.querySelectorAll(".feature-row, .contact-button")];
    return elements.map((element) => element.getBoundingClientRect().height);
  });
  expect(targetHeights.length).toBeGreaterThan(0);
  expect(targetHeights.every((height) => height >= 44)).toBe(true);

  // Keyboard focus-visible outline is rendered
  const firstFeature = page.locator(".feature-row").first();
  await firstFeature.focus();
  const outlineStyle = await firstFeature.evaluate((element) => getComputedStyle(element).outlineStyle);
  expect(outlineStyle).not.toBe("none");

  // Switch language to Roman Urdu and verify lang attribute + Privacy copy
  await page.locator(".language-pill").click();
  await page.getByRole("button", { name: "Roman Urdu" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ur");

  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page.locator(".placeholder-copy")).toContainText("one-way hash");
  await page.locator(".back-button").click();

  await page.getByRole("link", { name: "Sharaait" }).click();
  await expect(page.locator(".placeholder-copy")).toContainText("Table Trivia");
});

test("paused account renders a neutral unavailable page with the restaurant name and footer", async ({ page }) => {
  await mockDinerConfig(page, { status: "paused", restaurant: { name: "Paused Cafe", logoUrl: null } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/r/paused-diner");

  await expect(page.locator(".paused-content h1")).toHaveText("Paused Cafe");
  await expect(page.locator(".paused-content p")).toHaveText("This page is taking a short break. Please ask a team member for the menu.");
  await expect(page.locator(".feature-section")).toHaveCount(0);
  await expect(page.locator(".diner-footer a")).toHaveCount(2);
});
