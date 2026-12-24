import { expect, test } from "@playwright/test";
import { pricing } from "../../src/config/pricing";

test("admin can delete an account from its actions after name confirmation, in English", async ({ page }) => {
  let deleted = false;
  let confirmedName = "";
  const account = {
    id: "account-delete-fixture", businessName: "Cafe Noor", ownerName: "Amina", ownerPhone: "03001234567",
    plan: "monthly", status: "active", trialEndsAt: "2027-01-01", trialEnabled: false, handoverOn: null,
    dueDate: "2027-01-01", daysRemaining: 16, cardsPlanned: 1, pricePerCardSnapshot: 600,
    latestPaymentId: null, paidUntil: null, graceDays: 7,
  };

  await page.route("**/api/admin/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/session")) return route.fulfill({ json: { data: { id: "admin-1", role: "admin", mustChangePassword: false } } });
    if (path.endsWith("/dashboard")) return route.fulfill({ json: { data: { cards_total: 0, cards_active: 0, paid_count: 0, unpaid_count: 0, paused_count: 0, trials_count: 0, due_next_7_days: [], in_grace: [], blocked: [], reminder_template: "" } } });
    if (path.endsWith("/support/unread-count")) return route.fulfill({ json: { data: { count: 0 } } });
    if (path.endsWith("/accounts") && request.method() === "GET") return route.fulfill({ json: { data: { items: deleted ? [] : [account] } } });
    if (path.endsWith(`/accounts/${account.id}/features`)) return route.fulfill({ json: { data: {
      packs: { basic: true, premium: false, advanced: false }, purchased_packs: ["basic"], pack_prices: { basic: 300, premium: 800, advanced: 1000 },
      all_features: false, addons: [], purchased: [], disabled: [], enabled: [], prices: {},
    } } });
    if (path.endsWith(`/accounts/${account.id}`) && request.method() === "GET") return route.fulfill({ json: { data: { account, owner: { username: "amina" }, payments: [] } } });
    if (path.endsWith(`/accounts/${account.id}`) && request.method() === "DELETE") {
      const body = JSON.parse(request.postData() ?? "{}") as { confirm_business_name?: string };
      confirmedName = body.confirm_business_name ?? "";
      deleted = true;
      return route.fulfill({ json: { data: { deleted: true } } });
    }
    return route.fulfill({ json: { data: {} } });
  });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/admin/");
  await expect(page.locator(".admin-sidebar")).toBeVisible();
  await expect(page.getByRole("button", { name: /^(EN|RU)$/u })).toHaveCount(0);
  await page.locator(".admin-sidebar").getByRole("button", { name: "Accounts", exact: true }).click();
  const accountRow = page.getByRole("row").filter({ hasText: "Cafe Noor" });
  await expect(accountRow).toBeVisible();
  await accountRow.getByRole("button", { name: "Delete account", exact: true }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  const confirm = dialog.getByLabel("Type the business name to confirm");
  await confirm.fill("Cafe Noor");
  await dialog.getByRole("button", { name: "Delete account", exact: true }).focus();
  await page.keyboard.press("Enter");
  expect(confirmedName).toBe("Cafe Noor");
  await expect(page.getByText("Account deleted. Payment history was retained.")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Cafe Noor" })).toHaveCount(0);
});

test("deleting a newly created account clears its temporary credentials", async ({ page }) => {
  let created = false;
  const account = { id: "new-account", businessName: "Cafe Noor", ownerName: "Amina", ownerPhone: "03001234567", plan: "monthly", status: "paused", trialEndsAt: "2027-01-01", paidUntil: null, graceDays: 7 };
  await page.route("**/api/admin/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/session")) return route.fulfill({ json: { data: { id: "admin", role: "admin", mustChangePassword: false } } });
    if (path.endsWith("/support/unread-count")) return route.fulfill({ json: { data: { count: 0 } } });
    if (path.endsWith("/dashboard")) return route.fulfill({ json: { data: { cards_total: 0, cards_active: 0, paid_count: 0, unpaid_count: 0, paused_count: 0, trials_count: 0, due_next_7_days: [], in_grace: [], blocked: [], reminder_template: "" } } });
    if (path.endsWith("/accounts/pricing")) return route.fulfill({ json: { data: { pricing, trial_days: 7 } } });
    if (path.endsWith("/accounts") && request.method() === "POST") {
      created = true;
      return route.fulfill({ status: 201, json: { data: { account, owner: { username: "amina", temporary_password: "temporary-secret" } } } });
    }
    if (path.endsWith("/accounts")) return route.fulfill({ json: { data: { items: created ? [account] : [] } } });
    if (path.endsWith("/features")) return route.fulfill({ json: { data: { packs: { basic: false, premium: false, advanced: false }, purchased_packs: [], pack_prices: pricing.packs, all_features: false, addons: [], purchased: [], disabled: [], enabled: [], prices: {} } } });
    if (path.endsWith("/accounts/new-account") && request.method() === "DELETE") { created = false; return route.fulfill({ json: { data: { id: account.id } } }); }
    if (path.endsWith("/accounts/new-account")) return route.fulfill({ json: { data: { account, owner: { username: "amina" }, payments: [] } } });
    return route.fulfill({ json: { data: {} } });
  });
  await page.goto("/admin/");
  await page.locator(".admin-sidebar").getByRole("button", { name: "Accounts", exact: true }).click();
  await page.getByRole("button", { name: "New account" }).click();
  await page.getByLabel("Business name").fill("Cafe Noor");
  await page.getByLabel("Owner name").fill("Amina");
  await page.getByLabel("Owner phone").fill("03001234567");
  await page.getByRole("checkbox", { name: /^Basic pack/ }).check();
  await expect(page.getByLabel("Paid on (Required)")).toHaveAttribute("required", "");
  await page.getByLabel("Paid on (Required)").fill("2026-12-13");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("temporary-secret")).toBeVisible();
  await page.getByRole("row").filter({ hasText: "Cafe Noor" }).getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByLabel("Type the business name to confirm").fill("Cafe Noor");
  await dialog.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByText("temporary-secret")).toHaveCount(0);
  await expect(page.getByText("Temporary owner credentials")).toHaveCount(0);
});
