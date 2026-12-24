import { expect, test, type Page } from "@playwright/test";
import { FEATURE_BLOCKS } from "../../src/shared/blocks";
import { DEFAULT_LANDING_CONTENT } from "../../src/shared/landing-defaults";

const account = { id: "a1", businessName: "Sample Restaurant Group", ownerName: "Sample Owner", ownerPhone: "03001234567", plan: "monthly", status: "active", trialEndsAt: "", paidUntil: "2026-12-31", graceDays: 7, latestPaymentId: "p1" };
const restaurant = { id: "r1", name: "Sample Restaurant", slug: "sample" };
const restaurantRow = { restaurant, account: { businessName: account.businessName, status: "active" } };
const card = { id: "c1", code: "TN-001", restaurant_id: "r1", restaurant_name: restaurant.name, table_number: 1, status: "active", owner_name: account.ownerName, owner_phone: account.ownerPhone, company: account.businessName, notes: null, nfc_url: "https://example.com" };
const riddles = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, question_en: `Question ${i + 1}`, question_ru: `Sawal ${i + 1}`, options_en: ["A", "B", "C", "D"], options_ru: ["A", "B", "C", "D"], correct_index: 0, hint_en: "", hint_ru: "", explanation_en: "", explanation_ru: "", category: "general", difficulty: "medium", active: true }));
const settings = {
  pricing: { base_card_rs: 100, monthly_card_rs: 100, yearly_card_rs: 1000, onetime_card_rs: 1000, basic_pack_rs: 100, premium_pack_rs: 200, advanced_pack_rs: 300, change_fee_rs: 0, annual_increase_step_rs: 0, annual_increase_years: 1, apply_increase_existing: false, one_time_multiplier: 10, physical_card_price_rs: 0, service_fee_rs: 0, addon_prices: Object.fromEntries(FEATURE_BLOCKS.map((key) => [key, null])), every_feature_price_rs: null },
  billing: { billing_period_mode: "anniversary", billing_period_days: 30, billing_grace_days: 7, trial_days: 14, billing_auto_block: true, billing_allow_advance: true, billing_reminder_days: [3, 1], billing_reminder_template: "Due {date}" },
  pages: { paused_page: { title_en: "Paused", title_ru: "Band", message_en: "Contact support", message_ru: "Support se rabta karein" }, support_whatsapp: "", powered_by_footer: "Tapnosh", fair_use_limit: 3 },
  system: { system_timezone: "Asia/Karachi", system_date_format: "dd MMM yyyy", system_currency: "Rs" },
};
async function mockAdmin(page: Page) {
  await page.route("**/api/admin/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    let data: unknown = {};
    if (path === "/api/admin/session") data = { id: "test" };
    else if (path === "/api/admin/support/unread-count") data = { count: 0 };
    else if (path === "/api/admin/dashboard") data = { cards_total: 1, cards_active: 1, paid_count: 1, unpaid_count: 0, paused_count: 0, trials_count: 0, due_next_7_days: [], in_grace: [], blocked: [], reminder_template: "" };
    else if (path === "/api/admin/accounts/options") data = { items: [{ id: account.id, businessName: account.businessName }] };
    else if (path === "/api/admin/accounts") data = { items: [account] };
    else if (path === "/api/admin/accounts/a1") data = { account, owner: { username: "sample" }, payments: [] };
    else if (path === "/api/admin/accounts/a1/features") data = { packs: { basic: false, premium: false, advanced: false }, purchased_packs: [], pack_prices: { basic: 100, premium: 200, advanced: 300 }, all_features: false, addons: [], purchased: [], disabled: [], enabled: [], prices: Object.fromEntries(FEATURE_BLOCKS.map((key) => [key, null])) };
    else if (path === "/api/admin/restaurants") data = { items: [restaurantRow] };
    else if (path === "/api/admin/restaurants/r1") data = { restaurant: { ...restaurant, address: null }, account, payments: [] };
    else if (path === "/api/admin/cards") data = method === "POST" ? { created: 1 } : { items: [card] };
    else if (path === "/api/admin/landing") data = DEFAULT_LANDING_CONTENT;
    else if (path === "/api/admin/settings") data = settings;
    else if (path === "/api/admin/support") data = { items: [], page: 1, page_size: 100, total: 0 };
    else if (path === "/api/admin/riddles") data = { items: riddles };
    await route.fulfill({ json: { data } });
  });
}
async function navigate(page: Page, name: string) {
  const side = page.locator(".admin-sidebar");
  const bottom = page.locator(".admin-bottom-nav");
  if (await page.locator(".admin-bottom-nav").isHidden()) await side.getByRole("button", { name, exact: true }).click();
  else if (["Dashboard", "Accounts", "Restaurants", "Cards"].includes(name)) await bottom.getByRole("button", { name, exact: true }).click();
  else {
    await bottom.getByRole("button", { name: "More" }).click();
    await page.getByRole("menuitem", { name, exact: true }).click();
  }
  await expect(page.locator(".admin-page-title")).toHaveText(name);
}
for (const viewport of [{ width: 1024, height: 574 }, { width: 526, height: 557 }, { width: 375, height: 557 }]) {
  test(`admin responsive layout at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await mockAdmin(page);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/admin/");
    await expect(page.locator(".dashboard-stat-card")).toHaveCount(8);
    const noOverflow = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await noOverflow();
    await page.screenshot({ path: `test-results/admin-dashboard-${viewport.width}.png` });
    await navigate(page, "Accounts");
    await expect(page.getByText(account.businessName, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Mark as paid" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByRole("button", { name: "Delete account", exact: true }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel", exact: true }).click();
    await noOverflow();
    await page.screenshot({ path: `test-results/admin-accounts-${viewport.width}.png` });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await navigate(page, "Restaurants");
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await expect(page.getByRole("button", { name: "Create restaurant" })).toBeVisible();
    await page.getByRole("button", { name: restaurant.name, exact: true }).click();
    await expect(page.getByRole("heading", { name: restaurant.name })).toBeVisible();
    await page.getByRole("button", { name: "Billing", exact: true }).click();
    await page.getByRole("button", { name: /← Restaurants/ }).click();
    await noOverflow();
    await navigate(page, "Cards");
    await page.getByRole("checkbox", { name: "Select all cards", exact: true }).check();
    await expect(page.getByRole("link", { name: "QR / SVG" })).toHaveAttribute("href", "/api/admin/cards/c1/qr.svg");
    await page.getByRole("button", { name: "Edit card" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    await noOverflow();
    await navigate(page, "New cards");
    await expect(page.getByText(/Count determines/)).toBeVisible();
    await page.getByRole("button", { name: "Generate cards" }).click();
    await expect(page.getByRole("status")).toContainText(/created/i);
    await navigate(page, "Support");
    await expect(page.locator(".admin-notice")).toHaveCount(0);
    await expect(page.locator(".support-empty-list")).toBeVisible();
    await expect(page.locator(".support-detail-empty")).toBeVisible();
    await page.screenshot({ path: `test-results/admin-support-${viewport.width}.png` });
    await noOverflow();
    await navigate(page, "Settings");
    await expect(page.getByText(/Pack prices are one-time/)).toBeVisible();
    await page.getByRole("button", { name: "Billing", exact: true }).click();
    await expect(page.getByText(/Number of days in each fixed/)).toHaveCount(0);
    await page.getByLabel("Billing period mode").selectOption("fixed_days");
    await expect(page.getByText(/Number of days in each fixed/)).toBeVisible();
    await noOverflow();
    await navigate(page, "Riddles");
    await expect(page.locator(".riddle-admin-row")).toHaveCount(12);
    await page.screenshot({ path: `test-results/admin-riddles-${viewport.width}.png` });
    await page.getByRole("button", { name: "Next page" }).click();
    await expect(page.getByText("Question 13", { exact: true })).toBeVisible();
    await page.getByRole("searchbox").fill("Question 25");
    await expect(page.locator(".riddle-admin-row")).toHaveCount(1);
    await noOverflow();
    await navigate(page, "Landing Page");
    if (viewport.width <= 950) {
      await page.locator(".landing-preview-trigger").first().click();
      await expect(page.locator(".landing-preview-column")).toBeVisible();
      await page.screenshot({ path: `test-results/admin-preview-${viewport.width}.png` });
      await page.locator(".landing-preview-close").click();
      await expect(page.locator(".landing-preview-column")).toBeHidden();
    } else await expect(page.locator(".landing-preview-column")).toBeVisible();
    await noOverflow();
    expect(errors).toEqual([]);
  });
}

