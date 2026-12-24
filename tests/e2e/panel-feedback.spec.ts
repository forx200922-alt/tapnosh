import { expect, test } from "@playwright/test";

test("restaurant panel shows newest guest feedback and filters by rating", async ({ page }) => {
  const allFeedback = [
    { id: "feedback-new", rating: 5, message: "Lovely dinner", name: "Ayesha", tableNumber: 7, createdAt: Date.UTC(2026, 11, 16, 18, 0) },
    { id: "feedback-four", rating: 4, message: "Quick service", name: null, tableNumber: null, createdAt: Date.UTC(2026, 11, 16, 17, 0) },
    { id: "feedback-old", rating: 2, message: "Food was cold", name: "Hamza", tableNumber: 2, createdAt: Date.UTC(2026, 11, 16, 16, 0) },
  ];
  const feedbackRequests: string[] = [];

  await page.route("**/api/panel/session", (route) => route.fulfill({ json: { data: { mustChangePassword: false, account: {
    businessName: "Cafe Noor", plan: "monthly", paidUntil: null, billingStatus: "active", billingDaysRemaining: 0, amountDueRs: 0,
    packBasic: true, packPremium: true, packAdvanced: false, enabledFeatures: ["feedback"],
  } } } }));
  await page.route("**/api/panel/restaurants", (route) => route.fulfill({ json: { data: { items: [{ id: "restaurant-1", name: "Cafe Noor", slug: "cafe-noor" }] } } }));
  await page.route("**/api/panel/stats**", (route) => route.fulfill({ json: { data: {
    card_taps: 0, page_opens: 0, unique_devices: 0, menu_opens: 0, quiz_completions: 0, most_loved: [], taps_by_day: [],
  } } }));
  await page.route("**/api/panel/feedback**", async (route) => {
    const url = new URL(route.request().url());
    feedbackRequests.push(url.search);
    const rating = url.searchParams.get("rating") ?? "all";
    const items = rating === "all" ? allFeedback : allFeedback.filter((item) => String(item.rating) === rating);
    await route.fulfill({ json: { data: { items } } });
  });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/panel/");
  await page.getByRole("button", { name: "Guest feedback", exact: true }).click();

  const items = page.locator(".panel-feedback-item");
  await expect(items).toHaveCount(3);
  await expect(items.nth(0)).toContainText("Lovely dinner");
  await expect(items.nth(1)).toContainText("Quick service");
  await expect(items.nth(1)).toContainText("Guest");
  await expect(items.nth(2)).toContainText("Food was cold");
  await expect(items.nth(0)).toContainText("Table 7");

  await page.getByLabel("Filter by rating").selectOption("4");
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText("Quick service");
  await expect(items.first()).toContainText("Guest");
  expect(feedbackRequests).toEqual(["?restaurant_id=restaurant-1&rating=all", "?restaurant_id=restaurant-1&rating=4"]);
});
