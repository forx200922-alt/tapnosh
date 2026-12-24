import { expect, test } from "@playwright/test";

test("restaurant delete and restore plus card edit and delete work on a phone", async ({ page }) => {
  let deleted = false;
  let hasCard = false;
  let createdAccountId = "";
  const restaurant = { restaurant: { id: "test-restaurant", name: "", slug: "test-restaurant", address: null }, account: { businessName: "Test account", status: "active" } };
  const card = { id: "test-card", code: "ABCDEFGH", restaurant_id: restaurant.restaurant.id, restaurant_name: "", slug: "test-restaurant", table_number: 9876, status: "active", owner_name: "Owner", owner_phone: "03000000000", company: "Test account", notes: null, nfc_url: "https://tapnosh.example/t/ABCDEFGH" };
  await page.route("**/api/admin/**", async (route) => {
    const request = route.request(); const url = new URL(request.url()); const path = url.pathname;
    if (path.endsWith("/session")) return route.fulfill({ json: { data: { id: "admin", role: "admin", mustChangePassword: false } } });
    if (path.endsWith("/dashboard")) return route.fulfill({ json: { data: { cards_total: 1, cards_active: 1, paid_count: 0, unpaid_count: 0, paused_count: 0, trials_count: 0, due_next_7_days: [], in_grace: [], blocked: [], reminder_template: "" } } });
    if (path.endsWith("/accounts/options")) return route.fulfill({ json: { data: { items: [{ id: "target-account", businessName: "Test account" }] } } });
    if (path.endsWith("/accounts")) {
      const pageNumber = Number(url.searchParams.get("page") ?? "1");
      const items = pageNumber === 1
        ? Array.from({ length: 100 }, (_, index) => ({ id: `account-${index}`, businessName: `Account ${index}` }))
        : [{ id: "target-account", businessName: "Test account" }];
      return route.fulfill({ json: { data: { items, page: pageNumber, page_size: 100 } } });
    }
    if (path.endsWith("/restaurants") && request.method() === "GET") {
      const items = deleted ? (url.searchParams.get("state") === "deleted" ? [restaurant] : []) : (url.searchParams.get("state") === "deleted" ? [] : [restaurant]);
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: { items } }) });
    }
    if (path.endsWith("/restaurants") && request.method() === "POST") { const payload = request.postDataJSON() as { account_id: string; name: string }; createdAccountId = payload.account_id; restaurant.restaurant.name = payload.name; return route.fulfill({ status: 201, json: { data: { id: restaurant.restaurant.id } } }); }
    if (path.endsWith("/restaurants/test-restaurant") && request.method() === "DELETE") { deleted = true; return route.fulfill({ json: { data: { deleted: true } } }); }
    if (path.endsWith("/restaurants/test-restaurant/restore")) { deleted = false; return route.fulfill({ json: { data: { restored: true } } }); }
    if (path.endsWith("/cards") && request.method() === "GET") return route.fulfill({ json: { data: { items: hasCard ? [card] : [] } } });
    if (path.endsWith("/cards") && request.method() === "POST") { hasCard = true; return route.fulfill({ status: 201, json: { data: { items: [{ id: card.id, code: card.code, table_number: card.table_number }] } } }); }
    if (path.endsWith("/cards/test-card") && request.method() === "PATCH") return route.fulfill({ json: { data: { id: card.id } } });
    if (path.endsWith("/cards/test-card") && request.method() === "DELETE") { hasCard = false; return route.fulfill({ json: { data: { deleted: true } } }); }
    return route.fulfill({ json: { data: {} } });
  });
  const name = "Phase5 Admin " + Date.now();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/admin/");
  const nav = page.locator(".admin-sidebar");
  await nav.getByRole("button", { name: "Restaurants", exact: true }).click();
  await expect(page.locator(".admin-page-title")).toHaveText("Restaurants");
  const accountSelect = page.locator(".admin-form-grid select");
  await expect(accountSelect.getByRole("option", { name: "Test account" })).toBeAttached();
  await accountSelect.selectOption("target-account");
  await page.locator(".admin-form-grid input").first().fill(name);
  await page.getByRole("button", { name: "Create restaurant", exact: true }).click();
  expect(createdAccountId).toBe("target-account");
  await expect(page.getByRole("row").filter({ hasText: name })).toBeVisible();
  const restaurantId = restaurant.restaurant.id;
  const createdCards = await page.evaluate(async (id) => (await fetch("/api/admin/cards", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ restaurant_id: id, tables: { count: 1, start_at: 9876 } }) })).status, restaurantId);
  expect(createdCards).toBe(201);
  await page.setViewportSize({ width: 360, height: 800 });
  const restaurantRow = page.getByRole("row").filter({ hasText: name });
  await restaurantRow.getByRole("button", { name: "Delete restaurant" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByLabel("Type the restaurant name to confirm").fill(name);
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete restaurant" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Restaurant moved to Deleted.")).toBeVisible();
  await page.getByRole("button", { name: "Deleted", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: name })).toBeVisible();
  await page.getByRole("row").filter({ hasText: name }).getByRole("button", { name: "Restore" }).click();

  await page.locator(".admin-bottom-nav").getByRole("button", { name: "Cards", exact: true }).click();
  const cardRow = page.getByRole("row").filter({ hasText: "9876" });
  await cardRow.getByRole("button", { name: "Edit card" }).click();
  await page.getByLabel("Notes").fill("Edited from mobile");
  await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Card updated.")).toBeVisible();
  await page.getByRole("row").filter({ hasText: "9876" }).getByRole("button", { name: "Delete card" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete card" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Card deleted.")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "9876" })).toHaveCount(0);
});
