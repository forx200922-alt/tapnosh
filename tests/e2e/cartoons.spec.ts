import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "block" });

const dinerConfig = { data: { status: "active", poweredBy: "Tapnosh", serverFeatures: true, turnstileSiteKey: "", restaurant: {
  slug: "test-cafe", name: "Test Cafe", tagline: null, welcomeMessage: null, address: null, logoUrl: null, coverUrl: null, coverUrl2x: null,
  coverPosition: { x: 0.5, y: 0.5 }, coverZoom: 1, theme: { background: "#0E1A2B", button: "#D99A2B", accent: "#F0B54A" },
  defaultLanguage: "en", googleReviewUrl: null, social: [], contact: { map_url: "https://maps.google.com" }, hours: null, openStatus: null,
  blocks: [{ key: "kids_corner", enabled: true }], menuMode: "digital", wifi: null, picMenu: [], feedback: null,
  gamesEnabled: [], truthDareSpicyEnabled: false, gamePhotos: [], puzzlePhoto: null, hasActiveDeals: false, tableNumber: null,
} } };

test("admin adds a cartoon and diner opens and closes one player", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const videos: Array<{ id: string; youtube_id: string; title: string; sort_order: number; is_active: boolean; status: string; last_checked_at: number; created_at: number; updated_at: number }> = [];
  await page.route("**/api/admin/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/admin/session") return route.fulfill({ json: { data: { id: "admin" } } });
    if (path === "/api/admin/support/unread-count") return route.fulfill({ json: { data: { count: 0 } } });
    if (path === "/api/admin/dashboard") return route.fulfill({ json: { data: {
      cards_total: 0, cards_active: 0, accounts_by_status: { trial: 0, active: 0, due: 0, overdue: 0, paused: 0 },
      paid_count: 0, unpaid_count: 0, paused_count: 0, trials_count: 0, due_next_7_days: [], in_grace: [], blocked: [], reminder_template: "",
    } } });
    if (path === "/api/admin/cartoons" && route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toEqual({ url: "https://youtu.be/Abc_def-123" });
      const video = { id: "video-1", youtube_id: "Abc_def-123", title: "Official cartoon", sort_order: 0, is_active: true, status: "ok", last_checked_at: 1, created_at: 1, updated_at: 1 };
      videos.push(video);
      return route.fulfill({ status: 201, json: { data: video } });
    }
    if (path === "/api/admin/cartoons") return route.fulfill({ json: { data: { items: videos, active_limit: 15 } } });
    return route.fulfill({ json: { data: {} } });
  });
  await page.route("https://i.ytimg.com/**", (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"/>' }));
  await page.goto("/admin/");
  await page.locator(".admin-bottom-nav").getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Cartoons", exact: true }).click();
  await page.getByLabel("YouTube link").fill("https://youtu.be/Abc_def-123");
  await page.getByRole("button", { name: "Add video" }).click();
  await expect(page.getByRole("button", { name: "Official cartoon" })).toBeVisible();

  await page.route("**/api/public/restaurants/**", (route) => route.fulfill({ json: route.request().url().includes("/cartoons")
    ? { data: videos.map(({ youtube_id, title }) => ({ youtube_id, title })) } : dinerConfig }));
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<html><body></body></html>" }));
  await page.goto("/r/test-cafe#kids");
  await page.getByRole("button", { name: "Cartoons", exact: true }).click();
  await expect(page.locator(".cartoon-grid img")).toHaveCount(1);
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.getByRole("button", { name: "Play: Official cartoon" }).click();
  await expect(page.locator("iframe")).toHaveCount(1);
  await expect(page.locator("iframe")).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/Abc_def-123?rel=0&mute=1&playsinline=1");
  await page.getByRole("button", { name: "Back", exact: true }).last().click();
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.locator(".cartoon-grid img")).toHaveCount(1);
});

test("hides an empty cartoon list", async ({ page }) => {
  await page.route("**/api/public/restaurants/**", (route) => route.fulfill({ json: route.request().url().includes("/cartoons")
    ? { data: [] } : dinerConfig }));
  const response = page.waitForResponse((item) => new URL(item.url()).pathname.endsWith("/cartoons"));
  await page.goto("/r/test-cafe#kids");
  await response;
  await expect(page.getByRole("heading", { name: "Kids' Corner" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cartoons", exact: true })).toHaveCount(0);
  await expect(page.locator(".cartoon-view iframe")).toHaveCount(0);
});

test("removes the player when offline and allows choosing another video", async ({ page, context }) => {
  const videos = [{ youtube_id: "Abc_def-123", title: "First cartoon" }, { youtube_id: "abcdefghijk", title: "Second cartoon" }];
  await page.route("**/api/public/restaurants/**", (route) => route.fulfill({ json: route.request().url().includes("/cartoons")
    ? { data: videos } : dinerConfig }));
  await page.route("https://i.ytimg.com/**", (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg"/>' }));
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<html></html>" }));
  await page.goto("/r/test-cafe#kids");
  await page.getByRole("button", { name: "Cartoons", exact: true }).click();
  await expect(page.locator(".cartoon-grid img[loading=lazy]")).toHaveCount(2);
  await expect(page.locator(".cartoon-view iframe")).toHaveCount(0);
  await page.getByRole("button", { name: "Play: First cartoon" }).click();
  const player = page.locator(".cartoon-view iframe");
  await expect(player).toHaveCount(1);
  await expect(player).toHaveAttribute("referrerpolicy", "strict-origin-when-cross-origin");
  await expect(player).toHaveAttribute("allow", "encrypted-media; picture-in-picture");
  await expect(player).toHaveJSProperty("allowFullscreen", true);
  await context.setOffline(true);
  await expect(page.getByText("Cartoons need an internet connection. Connect and try again.")).toBeVisible();
  await expect(player).toHaveCount(0);
  await context.setOffline(false);
  await page.getByRole("button", { name: "Play: Second cartoon" }).click();
  await expect(player).toHaveCount(1);
  await expect(player).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/abcdefghijk?rel=0&mute=1&playsinline=1");
  await page.getByRole("button", { name: "Back", exact: true }).last().click();
  await expect(player).toHaveCount(0);
});
