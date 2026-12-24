import { expect, test } from "@playwright/test";

test("owner edits website and switches menu display within the panel", async ({ page }) => {
  await page.route("**/api/panel/session", (route) => route.fulfill({ json: { data: { account: {
    businessName: "Cafe Noor", plan: "monthly", billingStatus: "active", packBasic: true, packPremium: true, packAdvanced: false, enabledFeatures: ["menu", "pic_menu"],
  } } } }));
  await page.route("**/api/panel/restaurants", (route) => route.fulfill({ json: { data: { items: [{ id: "restaurant-1", name: "Cafe Noor", slug: "cafe-noor" }] } } }));
  await page.route("**/api/panel/stats**", (route) => route.fulfill({ json: { data: null } }));
  let saved: Record<string, unknown> | undefined;
  await page.route("**/api/panel/restaurants/restaurant-1/page", async (route) => {
    if (route.request().method() === "PATCH") {
      saved = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({ json: { data: { saved: true } } });
    } else await route.fulfill({ json: { data: {
      name: "Cafe Noor", tagline: null, welcome_message: null, address: null, google_map_location: null, radius_m: 100, google_review_url: null, contact: {},
      theme: { background: "#0E1A2B", button: "#D99A2B", accent: "#F0B54A" }, default_language: "en",
      logo_key: null, cover_key: null, cover_position: { x: 0.5, y: 0.5 }, cover_zoom: 1,
      blocks: [{ key: "games", enabled: true }], block_available: { games: true },
    } } });
  });
  let mode = "picture";
  await page.route("**/api/panel/restaurants/restaurant-1/menu-mode", async (route) => {
    if (route.request().method() === "PUT") {
      mode = (route.request().postDataJSON() as { menuMode: string }).menuMode;
      await route.fulfill({ json: { data: { menuMode: mode } } });
    } else await route.fulfill({ json: { data: { menuMode: mode, canPictureMenu: true, canDigitalMenu: true } } });
  });
  await page.route("**/api/panel/restaurants/restaurant-1/**", (route) => route.fallback());
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/panel/");
    const help = page.locator(".panel-help-footer");
    await expect(help).toBeVisible();
    const [footer, content] = await Promise.all([help.boundingBox(), page.locator(".panel-content").boundingBox()]);
    expect(footer).not.toBeNull(); expect(content).not.toBeNull();
    if (footer && content) {
      expect(footer.x).toBeGreaterThanOrEqual(content.x);
      expect(footer.x + footer.width).toBeLessThanOrEqual(content.x + content.width + 1);
    }
    await page.getByRole("button", { name: "Restaurant website" }).click();
    await page.getByLabel("Restaurant name").fill("Cafe Noor updated");
    await page.getByRole("button", { name: "Save changes" }).last().click();
    await expect.poll(() => saved?.name).toBe("Cafe Noor updated");
  }
  await page.getByRole("button", { name: "Picture Menu" }).click();
  const displayChoices = page.getByRole("group", { name: "Menu display" });
  await expect(displayChoices.getByRole("button", { name: "Digital Picture Menu" })).toHaveAttribute("aria-pressed", "true");
  await displayChoices.getByRole("button", { name: "Digital Product Menu" }).click();
  await page.locator("section").filter({ has: page.getByRole("heading", { name: "Menu display" }) }).getByRole("button", { name: "Save changes" }).click();
  await expect.poll(() => mode).toBe("digital");
  await expect(displayChoices.getByRole("button", { name: "Digital Product Menu" })).toHaveAttribute("aria-pressed", "true");
});

test("owner can select related products in the product editor", async ({ page }) => {
  await page.route("**/api/panel/session", (route) => route.fulfill({ json: { data: { account: {
    businessName: "Cafe Noor", plan: "monthly", billingStatus: "active", packBasic: true, packPremium: true, packAdvanced: false, enabledFeatures: ["menu"],
  } } } }));
  await page.route("**/api/panel/restaurants", (route) => route.fulfill({ json: { data: { items: [{ id: "restaurant-1", name: "Cafe Noor", slug: "cafe-noor" }] } } }));
  await page.route("**/api/panel/stats**", (route) => route.fulfill({ json: { data: null } }));
  await page.route("**/api/panel/restaurants/restaurant-1/menu-mode", (route) => route.fulfill({
    json: { data: { menuMode: "digital", canPictureMenu: true, canDigitalMenu: true } },
  }));
  const dish = { categoryId: "category-1", nameRu: "", descriptionEn: "", descriptionRu: "", priceRs: 100, photoKey480: null, photoKey960: null, tags: [], bestSeller: false, available: true, relatedDishIds: [], sort: 0 };
  let saved: { relatedDishIds: string[] } | undefined;
  await page.route("**/api/panel/restaurants/restaurant-1/menu", (route) => route.fulfill({ json: { data: {
    categories: [{ id: "category-1", nameEn: "Food", nameRu: "", sort: 0 }],
    dishes: [{ ...dish, id: "dish-1", nameEn: "Rice" }, { ...dish, id: "dish-2", nameEn: "Salad" }],
  } } }));
  await page.route("**/api/panel/restaurants/restaurant-1/dishes/dish-1", async (route) => {
    saved = route.request().postDataJSON() as { relatedDishIds: string[] };
    await route.fulfill({ json: { data: { saved: true } } });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/panel/");
  await page.getByRole("button", { name: "Picture Menu", exact: true }).click();
  await page.getByRole("button", { name: "Digital Product Menu" }).click();
  await page.getByRole("button", { name: /Rice/ }).click();
  await page.getByRole("group", { name: "Related products" }).getByLabel("Salad").check();
  await page.getByRole("button", { name: "Save changes" }).last().click();
  await expect.poll(() => saved?.relatedDishIds).toEqual(["dish-2"]);
});
