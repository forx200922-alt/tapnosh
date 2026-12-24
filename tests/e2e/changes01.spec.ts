import { expect, test, type Page } from "@playwright/test";

async function openEditor(page: Page) {
  const origin = new URL(process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:8787").origin;
  const login = await page.request.post("/api/auth/login", { headers: { Origin: origin }, data: { username: "changes01", password: "Changes01-local-test-only" } });
  expect(login.ok()).toBe(true);
  await page.goto("/admin/");
  await page.locator(".admin-sidebar").getByRole("button", { name: "Restaurants", exact: true }).click();
  await page.mouse.move(600, 240);
  await expect(page.locator(".admin-sidebar")).toHaveCSS("width", "216px");
  await page.getByRole("button", { name: /^Changes01 Cafe/ }).click();
  await page.getByRole("button", { name: "Page", exact: true }).click();
  await expect(page.getByLabel("Tagline", { exact: true })).toBeVisible();
}

test("logo and cover upload, display, replacement and original size validation", async ({ page, baseURL }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openEditor(page);
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas"); canvas.width = 1600; canvas.height = 900;
    const context = canvas.getContext("2d")!; context.fillStyle = "#D99A2B"; context.fillRect(0, 0, 1600, 900);
    return canvas.toDataURL("image/png").split(",")[1]!;
  });
  for (const [index, width, height] of [[0, 512, 512], [1, 1600, 600]]) {
    const result = page.waitForResponse((response) => response.url().endsWith("/api/admin/uploads"));
    await page.locator('input[type="file"]').nth(index!).setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: Buffer.from(base64, "base64") });
    const response = await result; expect(response.status()).toBe(201);
    const { data } = await response.json() as { data: { key: string } };
    const dimensions = await page.evaluate(async (url) => { const response = await fetch(url); const image = await createImageBitmap(await response.blob()); return [image.width, image.height]; }, `${baseURL}/img/${data.key}`);
    expect(dimensions).toEqual([width, height]);
  }
  await page.locator('input[type="file"]').first().setInputFiles({ name: "huge.png", mimeType: "image/png", buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
  await expect(page.getByRole("alert")).toContainText("10 MB");
  expect(errors).toEqual([]);
});

test("restaurant fields persist across partial save and reload", async ({ page }) => {
  await openEditor(page);
  const before = await page.request.get("/api/admin/restaurants/01J00000000000000000000002/page");
  const original = await before.json() as { data: { logo_key: string; cover_key: string } };
  await page.getByLabel("Restaurant name", { exact: true }).fill("Changes01 Cafe edited");
  await page.getByLabel("Tagline", { exact: true }).fill("Fresh local food");
  await page.getByLabel("Cover zoom", { exact: true }).fill("1.7");
  if (await page.getByRole("textbox", { name: "Social links", exact: true }).count() === 0) await page.getByRole("button", { name: "Add social link" }).click();
  await page.getByRole("textbox", { name: "Social links", exact: true }).first().fill("https://instagram.com/changes01");
  const monday = page.locator(".website-hours-row").first();
  await monday.getByRole("checkbox").uncheck();
  await monday.getByLabel("Opens", { exact: true }).fill("10:30");
  await monday.getByLabel("Closes", { exact: true }).fill("22:30");
  const saved = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().endsWith("/page"));
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const response = await saved; expect(response.ok()).toBe(true);
  const payload = response.request().postDataJSON() as Record<string, unknown>;
  expect(payload).not.toHaveProperty("logo_key"); expect(payload).not.toHaveProperty("cover_key"); expect(payload).not.toHaveProperty("theme");
  await page.reload(); await page.locator(".admin-sidebar").getByRole("button", { name: "Restaurants", exact: true }).click(); await page.mouse.move(600, 240); await expect(page.locator(".admin-sidebar")).toHaveCSS("width", "216px");
  await page.getByRole("button", { name: "Changes01 Cafe edited", exact: true }).click();
  await page.getByRole("button", { name: "Page", exact: true }).click();
  await expect(page.getByLabel("Restaurant name", { exact: true })).toHaveValue("Changes01 Cafe edited");
  await expect(page.getByLabel("Tagline", { exact: true })).toHaveValue("Fresh local food");
  await expect(page.getByLabel("Cover zoom", { exact: true })).toHaveValue("1.7");
  await expect(page.getByRole("textbox", { name: "Social links", exact: true }).first()).toHaveValue("https://instagram.com/changes01");
  await expect(page.locator(".website-hours-row").first().getByLabel("Opens", { exact: true })).toHaveValue("10:30");
  const after = await page.request.get("/api/admin/restaurants/01J00000000000000000000002/page");
  const updated = await after.json() as { data: { logo_key: string; cover_key: string } };
  expect(updated.data.logo_key).toBe(original.data.logo_key); expect(updated.data.cover_key).toBe(original.data.cover_key);
});

test("cover preview focus can be dragged before saving", async ({ page }) => {
  await openEditor(page);
  const preview = page.locator(".website-phone-cover");
  const bounds = await preview.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + bounds!.width / 2 + 36, bounds!.y + bounds!.height / 2 + 18, { steps: 3 });
  await page.mouse.up();
  await expect(page.getByLabel("x", { exact: true })).not.toHaveValue("0.5");
});

test("admin and restaurant navigation fit mobile screens and expose desktop sidebars", async ({ page }) => {
  const origin = new URL(process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:8787").origin;
  await page.setViewportSize({ width: 360, height: 800 });
  const adminLogin = await page.request.post("/api/auth/login", { headers: { Origin: origin }, data: { username: "changes01", password: "Changes01-local-test-only" } });
  expect(adminLogin.ok()).toBe(true);
  await page.goto("/admin/");
  const adminMobileNav = page.locator(".admin-bottom-nav");
  await expect(adminMobileNav.getByRole("button")).toHaveCount(5);
  await expect(adminMobileNav.getByRole("button", { name: "More" })).toHaveAttribute("aria-expanded", "false");
  await adminMobileNav.getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("menuitem", { name: "New cards" })).toBeVisible();
  await page.screenshot({ path: ".wrangler/admin-mobile-more.png", fullPage: true });
  await page.getByRole("menuitem", { name: "New cards" }).click();
  await expect(page.locator(".admin-page-title")).toHaveText("New cards");

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.mouse.move(700, 450);
  await expect(page.locator(".admin-sidebar")).toHaveCSS("width", "216px");
  await page.screenshot({ path: ".wrangler/admin-desktop-collapsed.png", fullPage: true });
  await page.locator(".admin-sidebar").hover();
  await expect(page.locator(".admin-sidebar")).toHaveCSS("width", "216px");
  await expect(page.locator(".admin-main")).toHaveCSS("margin-left", "216px");
  await expect(page.locator('.admin-sidebar [aria-current="page"]')).toBeVisible();
  await page.screenshot({ path: ".wrangler/admin-desktop-expanded.png", fullPage: true });

  const ownerLogin = await page.request.post("/api/auth/login", { headers: { Origin: origin }, data: { username: "changes01owner", password: "Changes01-owner-local-test-only" } });
  expect(ownerLogin.ok()).toBe(true);
  await page.goto("/panel/");
  await page.setViewportSize({ width: 360, height: 800 });
  const panelMobileNav = page.locator(".panel-mobile-tabbar");
  await expect(panelMobileNav.getByRole("button")).toHaveCount(5);
  await panelMobileNav.getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("menuitem", { name: "Account" })).toBeVisible();
  await page.screenshot({ path: ".wrangler/panel-mobile-more.png", fullPage: true });

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator(".panel-tabbar")).toBeVisible();
  await page.mouse.move(700, 450);
  await expect(page.locator(".panel-tabbar")).toHaveCSS("width", "72px");
  await page.screenshot({ path: ".wrangler/panel-desktop-collapsed.png", fullPage: true });
  await page.locator(".panel-tabbar").hover();
  await expect(page.locator(".panel-tabbar")).toHaveCSS("width", "248px");
  await expect(page.locator('.panel-tabbar [aria-current="page"]')).toBeVisible();
  await page.screenshot({ path: ".wrangler/panel-desktop-expanded.png", fullPage: true });
});
