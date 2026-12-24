import { expect, test } from "@playwright/test";

test("panel Help links submit support and admin resolves the message", async ({ page }) => {
  let submitted = false;
  let submissionBody = "";
  let status: "new" | "read" | "resolved" = "new";
  let internalNote: string | null = null;
  let ownerAuthenticated = false;

  await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js*", (route) => route.fulfill({
    contentType: "application/javascript",
    body: "window.turnstile={render:(_host,options)=>{setTimeout(()=>options.callback('e2e-turnstile-token'),0);return 'e2e-widget';},execute:()=>{},remove:()=>{}};",
  }));
  await page.route("**/api/public/support/config", (route) => route.fulfill({ json: { data: { turnstileSiteKey: "e2e-site-key" } } }));
  await page.route("**/api/public/support", async (route) => {
    if (route.request().method() !== "POST") return route.fulfill({ status: 405 });
    submissionBody = route.request().postData() ?? "";
    submitted = true;
    return route.fulfill({ status: 201, json: { data: { id: "message-1" } } });
  });
  await page.route("**/api/auth/login", (route) => { ownerAuthenticated = true; return route.fulfill({ status: 200, json: { data: { success: true } } }); });
  await page.route("**/api/panel/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (!ownerAuthenticated) return route.fulfill({ status: 401, json: { error: { code: "unauthorized" } } });
    if (path.endsWith("/session")) return route.fulfill({ json: { data: { account: {
      businessName: "Cafe Noor", plan: "monthly", paidUntil: null, billingStatus: "active", billingDaysRemaining: 0, amountDueRs: 0,
      packBasic: true, packPremium: true, packAdvanced: false, enabledFeatures: ["menu"],
    } } } });
    if (path.endsWith("/restaurants")) return route.fulfill({ json: { data: { items: [{ id: "restaurant-1", name: "Cafe Noor", slug: "cafe-noor" }] } } });
    if (path.endsWith("/stats")) return route.fulfill({ json: { data: { card_taps: 0, page_opens: 0, unique_devices: 0, menu_opens: 0, quiz_completions: 0, most_loved: [], taps_by_day: [] } } });
    return route.fulfill({ json: { data: {} } });
  });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/panel/");
  await expect(page.locator(".panel-login")).toBeVisible();
  await page.getByRole("link", { name: "Help and contact" }).click();
  await expect(page).toHaveURL(/\/help$/u);
  await page.locator('input[name="name"]').fill("Amina");
  await page.locator('input[name="restaurant_name"]').fill("Cafe Noor");
  await page.locator('input[name="email"]').fill("amina@example.com");
  await page.locator('input[name="subject"]').fill("Menu help");
  await page.locator('textarea[name="message"]').fill("Please help me update the menu on my restaurant page.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByRole("status")).toContainText("Your message has been sent");
  expect(submitted).toBe(true);
  expect(submissionBody).toContain("e2e-turnstile-token");

  await page.goto("/panel/");
  await page.getByLabel("Username").fill("owner");
  await page.getByLabel("Password").fill("not-used-in-this-mock");
  await page.getByRole("button", { name: "Sign in" }).click();
  const footerHelp = page.locator(".panel-help-footer a");
  await expect(footerHelp).toHaveAttribute("href", "/help?restaurant_id=restaurant-1");
  await footerHelp.click();
  await expect(page).toHaveURL(/restaurant_id=restaurant-1/u);

  await page.route("**/api/admin/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path.endsWith("/session")) return route.fulfill({ json: { data: { id: "admin-1", role: "admin", mustChangePassword: false } } });
    if (path.endsWith("/dashboard")) return route.fulfill({ json: { data: { cards_total: 0, cards_active: 0, paid_count: 0, unpaid_count: 0, paused_count: 0, trials_count: 0, due_next_7_days: [], in_grace: [], blocked: [], reminder_template: "" } } });
    if (path.endsWith("/support/unread-count")) return route.fulfill({ json: { data: { count: status === "new" ? 1 : 0 } } });
    if (path.endsWith("/support") && request.method() === "GET") {
      const matches = submitted && (url.searchParams.get("status") === "all" || url.searchParams.get("status") === status);
      const items = matches ? [{ id: "message-1", name: "Amina", restaurant_name: "Cafe Noor", restaurant_id: "restaurant-1", phone: null, email: "amina@example.com", subject: "Menu help", status, created_at: 1797420000000, has_screenshot: false }] : [];
      return route.fulfill({ json: { data: { items, page: 1, page_size: 100, total: items.length } } });
    }
    if (path.endsWith("/support/message-1") && request.method() === "GET") {
      if (status === "new") status = "read";
      return route.fulfill({ json: { data: { id: "message-1", name: "Amina", restaurant_name: "Cafe Noor", restaurant_id: "restaurant-1", phone: null, email: "amina@example.com", subject: "Menu help", message: "Please help me update the menu on my restaurant page.", status, internal_note: internalNote, created_at: 1797420000000, screenshot_url: null } } });
    }
    if (path.endsWith("/support/message-1") && request.method() === "PATCH") {
      const body = JSON.parse(request.postData() ?? "{}") as { status: "new" | "read" | "resolved"; internal_note: string };
      status = body.status;
      internalNote = body.internal_note;
      return route.fulfill({ json: { data: { id: "message-1", status, internal_note: internalNote } } });
    }
    return route.fulfill({ json: { data: {} } });
  });

  await page.goto("/admin/");
  await page.locator(".admin-sidebar").getByRole("button", { name: "Support", exact: true }).click();
  const messageRow = page.locator(".support-list-item");
  await expect(messageRow).toContainText("Menu help");
  await messageRow.click();
  await expect(page.locator(".support-message")).toContainText("Please help me update the menu");
  await page.locator(".support-status-field select").selectOption("resolved");
  await page.getByLabel("Internal note").fill("Sent the menu instructions.");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toContainText("Support message updated.");
  expect(status).toBe("resolved");
  expect(internalNote).toBe("Sent the menu instructions.");
  await page.getByRole("group", { name: "Status" }).getByRole("button", { name: "Resolved" }).click();
  await expect(page.locator(".support-list-item")).toContainText("Menu help");
});
