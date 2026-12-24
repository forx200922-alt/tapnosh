import { afterEach, describe, expect, it } from "vitest";
import { Hono } from "hono";
import { drizzle } from "drizzle-orm/d1";
import { restaurants, phaseOneSchema } from "../../src/server/lib/schema";
import { panelMenuRoutes } from "../../src/server/panel/menu-routes";
import { panelContentRoutes } from "../../src/server/panel/content-routes";
import type { PanelEnvironment } from "../../src/server/panel/routes";
import { createD1Harness } from "../helpers/d1";
import { filterMenuModeBlocks, getEnabledFeatures } from "../../src/shared/entitlements";
import { PIC_MENU_IMAGE_LIMIT } from "../../src/shared/constants";

const harnesses: ReturnType<typeof createD1Harness>[] = [];
afterEach(() => { harnesses.splice(0).forEach(({ sql }) => sql.close()); });

function setup(options: { basic?: boolean; premium?: boolean; restaurantAccountId?: string; menuMode?: "picture" | "digital" } = {}) {
  const harness = createD1Harness(); harnesses.push(harness);
  const now = Date.now();
  for (const accountId of ["account-a", "account-b"]) {
    harness.sql.prepare(`INSERT INTO accounts (id, business_name, owner_name, owner_phone, plan, status, trial_ends_at, started_at, pack_basic, pack_premium, pack_advanced, created_at)
      VALUES (?, ?, 'Owner', '03000000000', 'monthly', 'trial', '2099-01-01', ?, ?, ?, 0, ?)`).run(
      accountId, accountId, now, accountId === "account-a" && options.basic ? 1 : 0,
      accountId === "account-a" && options.premium ? 1 : 0, now,
    );
  }
  harness.sql.prepare("INSERT INTO restaurants (id, account_id, name, slug, menu_mode, created_at) VALUES ('restaurant-a', ?, 'Cafe', 'cafe', ?, ?)")
    .run(options.restaurantAccountId ?? "account-a", options.menuMode ?? "picture", now);
  const app = new Hono<PanelEnvironment>();
  app.use("*", async (context, next) => { context.set("actor", { id: "owner-a", role: "owner", accountId: "account-a", mustChangePassword: false }); await next(); });
  app.route("/restaurants", panelMenuRoutes);
  app.route("/content", panelContentRoutes);
  return { ...harness, app, env: { DB: harness.database } as Env };
}

describe("restaurant menu mode", () => {
  it("rejects menu reads and changes for one-time accounts", async () => {
    const context = setup({ basic: true, premium: true });
    context.sql.prepare("UPDATE accounts SET plan = 'onetime' WHERE id = 'account-a'").run();
    const path = "/restaurants/restaurant-a/menu-mode";
    const response = await context.app.request(path, {}, context.env);
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: "server_features_disabled" } });
    const update = await context.app.request(path, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ menuMode: "digital" }),
    }, context.env);
    expect(update.status).toBe(403);
  });
  it("saves picture pages and product categories and dishes for an entitled owner", async () => {
    const context = setup({ basic: true, premium: true });
    const json = (value: unknown) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) });
    const picture = await context.app.request("/content/restaurant-a/pic-menu", json({
      key480: "restaurants/restaurant-a/pic_menu/page-480.webp", key960: "restaurants/restaurant-a/pic_menu/page-960.webp",
    }), context.env);
    expect(picture.status).toBe(201);
    const category = await context.app.request("/restaurants/restaurant-a/categories", json({ nameEn: "Drinks", nameRu: "Mashroobat" }), context.env);
    expect(category.status).toBe(201);
    const { data: { id: categoryId } } = await category.json() as { data: { id: string } };
    const dish = await context.app.request("/restaurants/restaurant-a/dishes", json({
      categoryId, nameEn: "Tea", nameRu: "Chai", descriptionEn: "", descriptionRu: "", priceRs: 150,
      photoKey480: "restaurants/restaurant-a/dish/photo-480.webp", photoKey960: "restaurants/restaurant-a/dish/photo-960.webp",
      tags: ["drink"], bestSeller: false, available: true, relatedDishIds: [],
    }), context.env);
    expect(dish.status).toBe(201);
    const menu = await context.app.request("/restaurants/restaurant-a/menu", {}, context.env);
    expect(menu.status).toBe(200);
    expect(await menu.json()).toMatchObject({ data: { categories: [{ nameEn: "Drinks" }], dishes: [{ nameEn: "Tea", priceRs: 150 }] } });
  });
  it.each([
    ["picture", ["pic_menu", "deals"]],
    ["digital", ["menu", "deals"]],
  ] as const)("shows only the %s menu block", (mode, expected) => {
    const blocks = ["pic_menu", "menu", "deals"].map((key) => ({ key: key as "pic_menu" | "menu" | "deals", enabled: true }));
    expect(filterMenuModeBlocks(blocks, mode).map(({ key }) => key)).toEqual(expected);
  });

  it("hides the taste quiz when the picture menu is selected", () => {
    const blocks = [{ key: "find_your_taste" as const, enabled: true }, { key: "menu" as const, enabled: true }];
    expect(filterMenuModeBlocks(blocks, "picture")).toEqual([]);
    expect(filterMenuModeBlocks(blocks, "digital")).toEqual(blocks);
  });

  it("offers both menu choices when both packs are enabled", () => {
    const features = getEnabledFeatures({ packs: { basic: true, premium: true, advanced: false }, all_features: false, addons: [] });
    expect(features.has("pic_menu")).toBe(true);
    expect(features.has("menu")).toBe(true);
  });

  it("allows an entitled owner to switch modes and persists the choice", async () => {
    const context = setup({ basic: true, premium: true });
    const initial = await context.app.request("/restaurants/restaurant-a/menu-mode", {}, context.env);
    expect(await initial.json()).toMatchObject({ data: { menuMode: "picture", canPictureMenu: true, canDigitalMenu: true } });
    const update = await context.app.request("/restaurants/restaurant-a/menu-mode", {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ menuMode: "digital" }),
    }, context.env);
    expect(update.status).toBe(200);
    const db = drizzle(context.database, { schema: phaseOneSchema });
    expect((await db.select({ menuMode: restaurants.menuMode }).from(restaurants).get())?.menuMode).toBe("digital");
  });

  it("rejects a mode outside the account's packs", async () => {
    const context = setup({ premium: true, menuMode: "digital" });
    const response = await context.app.request("/restaurants/restaurant-a/menu-mode", {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ menuMode: "picture" }),
    }, context.env);
    expect(response.status).toBe(403);
    expect((await response.json() as { error: { code: string } }).error.code).toBe("pack_required");
  });

  it("keeps mode settings scoped to the signed-in account", async () => {
    const context = setup({ basic: true, restaurantAccountId: "account-b" });
    const response = await context.app.request("/restaurants/restaurant-a/menu-mode", {}, context.env);
    expect(response.status).toBe(404);
  });

  it("rejects access to a deleted restaurant owned by the account", async () => {
    const context = setup({ basic: true, premium: true });
    context.sql.prepare("UPDATE restaurants SET deleted_at = ? WHERE id = 'restaurant-a'").run(Date.now());
    const response = await context.app.request("/restaurants/restaurant-a/menu-mode", {}, context.env);
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("enforces the shared picture-menu image limit on the server", async () => {
    const context = setup({ basic: true });
    for (let index = 0; index < PIC_MENU_IMAGE_LIMIT; index += 1) {
      context.sql.prepare("INSERT INTO pic_menu_images (id, restaurant_id, key_480, key_960, sort, created_at) VALUES (?, 'restaurant-a', ?, ?, ?, ?)")
        .run(`image-${index}`, `restaurants/restaurant-a/pic_menu/${index}-480.webp`, `restaurants/restaurant-a/pic_menu/${index}-960.webp`, index, Date.now());
    }
    const response = await context.app.request("/content/restaurant-a/pic-menu", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        key480: "restaurants/restaurant-a/pic_menu/new-480.webp", key960: "restaurants/restaurant-a/pic_menu/new-960.webp",
      }),
    }, context.env);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "image_limit_reached" } });
  });
});
