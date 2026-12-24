import { expect, test } from "@playwright/test";

const account = { id: "account-1", businessName: "Cafe Noor", ownerName: "Owner", ownerPhone: "923001112233", plan: "monthly", status: "unpaid", trialEndsAt: "2026-12-12", trialEnabled: false, handoverOn: "2026-12-13", dueDate: "2026-12-13", daysRemaining: 0, cardsPlanned: 2, pricePerCardSnapshot: 600, latestPaymentId: null, paidUntil: null, graceDays: 7 };

test("admin marks a due account paid from the account list", async ({ page }) => {
  let payment: Record<string, unknown> | null = null;
  await page.route("**/api/admin/session", (route) => route.fulfill({ json: { data: { id: "admin", role: "admin", mustChangePassword: false } } }));
  await page.route("**/api/admin/accounts", (route) => route.fulfill({ json: { data: { items: [account], page: 1, page_size: 25 } } }));
  await page.route("**/api/admin/accounts/account-1/payments", async (route) => {
    payment = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({ status: 201, json: { data: { ids: ["payment-1"], paid_until: "2027-01-12", status: "active" } } });
  });
  await page.goto("/admin/");
  await page.locator(".admin-sidebar").getByRole("button", { name: "Accounts", exact: true }).click();
  await page.getByRole("button", { name: "Mark as Paid" }).click();
  await expect(page.getByRole("dialog", { name: "Mark as Paid" })).toBeVisible();
  await expect(page.getByLabel("Total received (Rs)")).toHaveValue("1200");
  await page.getByLabel("Number of months").fill("2");
  await expect(page.getByLabel("Total received (Rs)")).toHaveValue("2400");
  await page.getByLabel("Total received (Rs)").fill("1200");
  await page.getByLabel("Paid on").fill("2026-12-13");
  await page.getByRole("button", { name: "Save payment" }).click();
  await expect.poll(() => payment).toMatchObject({ from_month: "2026-12", months: 2, amount_rs: 1200, paid_on: "2026-12-13", method: "cash" });
});

test("void confirmation identifies the payment and shows the reason in history", async ({ page }) => {
  let voidReason: string | null = null;
  const payment = { id: "payment-1", kind: "first", amountRs: 600, paidOn: "2026-12-13", periodStart: "2026-12-13", periodEnd: "2027-01-12", voidedAt: null as number | null, voidReason: null as string | null, note: null, paymentMethod: "cash", packKey: null };
  await page.route("**/api/admin/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/session")) return route.fulfill({ json: { data: { id: "admin", role: "admin", mustChangePassword: false } } });
    if (path.endsWith("/support/unread-count")) return route.fulfill({ json: { data: { count: 0 } } });
    if (path.endsWith("/dashboard")) return route.fulfill({ json: { data: { cards_total: 0, cards_active: 0, paid_count: 0, unpaid_count: 0, paused_count: 0, trials_count: 0, due_next_7_days: [], in_grace: [], blocked: [], reminder_template: "" } } });
    if (path.endsWith("/accounts")) return route.fulfill({ json: { data: { items: [{ ...account, latestPaymentId: voidReason ? null : payment.id }] } } });
    if (path.endsWith("/features")) return route.fulfill({ json: { data: { packs: { basic: false, premium: false, advanced: false }, purchased_packs: [], pack_prices: { basic: 300, premium: 800, advanced: 1000 }, all_features: false, addons: [], purchased: [], disabled: [], enabled: [], prices: {} } } });
    if (path.endsWith("/payments/payment-1/void")) {
      voidReason = (request.postDataJSON() as { void_reason: string }).void_reason;
      payment.voidedAt = 1; payment.voidReason = voidReason;
      return route.fulfill({ json: { data: { id: payment.id } } });
    }
    if (path.endsWith("/accounts/account-1")) return route.fulfill({ json: { data: { account, owner: { username: "owner" }, payments: [payment] } } });
    return route.fulfill({ json: { data: {} } });
  });
  await page.goto("/admin/");
  await page.locator(".admin-sidebar").getByRole("button", { name: "Accounts", exact: true }).click();
  await page.getByRole("button", { name: "Mark unpaid" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Rs 600");
  await expect(dialog).toContainText("2026-12-13");
  await dialog.getByLabel(/Reason for voiding/).fill("Duplicate entry");
  await dialog.getByRole("button", { name: "Void payment" }).click();
  await expect(page.getByRole("cell", { name: "Duplicate entry" })).toBeVisible();
  expect(voidReason).toBe("Duplicate entry");
});

test("admin confirms a pack price before enabling it", async ({ page }) => {
  let premium = false;
  let purchase: Record<string, unknown> | null = null;
  const prices = Object.fromEntries(["google_review", "wifi", "pic_menu", "menu", "deals", "find_your_taste", "daily_spin", "daily_challenge", "table_trivia", "games", "kids_corner", "testimonials", "split_bill", "payment_details", "feedback"].map((key) => [key, null]));
  await page.route("**/api/admin/session", (route) => route.fulfill({ json: { data: { id: "admin", role: "admin", mustChangePassword: false } } }));
  await page.route("**/api/admin/accounts", (route) => route.fulfill({ json: { data: { items: [account], page: 1, page_size: 25 } } }));
  await page.route("**/api/admin/accounts/account-1", (route) => route.fulfill({ json: { data: { account, owner: { username: "owner" }, payments: [] } } }));
  await page.route("**/api/admin/accounts/account-1/features", (route) => route.fulfill({ json: { data: {
    packs: { basic: false, premium, advanced: false }, purchased_packs: premium ? ["premium"] : [], pack_prices: { basic: 300, premium: 800, advanced: 1000 },
    all_features: false, addons: [], purchased: [], disabled: [], enabled: premium ? ["menu", "deals", "games"] : [], prices,
  } } }));
  await page.route("**/api/admin/accounts/account-1/packs/premium", async (route) => {
    purchase = route.request().postDataJSON() as Record<string, unknown>;
    premium = true;
    await route.fulfill({ json: { data: { pack_key: "premium", enabled: true, charge_rs: 800 } } });
  });
  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto("/admin/");
  await page.locator(".admin-sidebar").getByRole("button", { name: "Accounts", exact: true }).click();
  await page.getByRole("button", { name: "Cafe Noor" }).click();
  await page.getByRole("checkbox", { name: /^Premium pack/ }).check();
  await expect.poll(() => purchase).toMatchObject({ enabled: true, confirmed_price_rs: 800 });
  await expect(page.getByRole("checkbox", { name: /^Premium pack/ })).toBeChecked();
});

test("blocked diner page shows the saved message and support action", async ({ page }) => {
  await page.route("**/api/public/restaurants/cafe-noor", (route) => route.fulfill({ json: { data: {
    status: "paused", reason: "blocked", whatsappUrl: "https://wa.me/923001112233", poweredBy: "Powered by Tapnosh",
    pausedPage: { title_en: "Service paused", title_ru: "Service ruki hui hai", message_en: "Please pay your fee to Tapnosh.", message_ru: "Tapnosh ki fee ada karein." },
    restaurant: { name: "Cafe Noor", logoUrl: null },
  } } }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/r/cafe-noor");
  await expect(page.locator(".paused-content")).toContainText("Please pay your fee to Tapnosh.");
  await expect(page.locator(".paused-content a")).toHaveAttribute("href", "https://wa.me/923001112233");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
