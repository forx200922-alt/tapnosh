import { expect, test } from "@playwright/test";

test("overdue restaurant account shows the Tapnosh fee lock on a phone", async ({ page }) => {
  await page.route("**/api/panel/session", (route) => route.fulfill({ json: { data: { mustChangePassword: false, account: {
    businessName: "Overdue Cafe", plan: "monthly", paidUntil: "2026-11-01", billingStatus: "overdue", billingDaysRemaining: 0, amountDueRs: 600,
    packBasic: true, packPremium: true, packAdvanced: false, enabledFeatures: ["menu"],
  } } } }));
  await page.route("**/api/panel/restaurants", (route) => route.fulfill({ json: { data: { items: [{ id: "branch-1", name: "Overdue Cafe", slug: "overdue-cafe" }] } } }));
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/panel/");
  await expect(page.locator(".panel-billing-lock")).toContainText("Please pay your fee to Tapnosh");
  await expect(page.locator(".panel-billing-lock")).toContainText("Rs 600");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
