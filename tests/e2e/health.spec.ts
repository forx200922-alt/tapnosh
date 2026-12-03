import { expect, test } from "@playwright/test";

test("health endpoint responds with the phase 0 payload", async ({ request }) => {
  const response = await request.get("/api/health");

  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ data: { status: "ok" } });
});

test("the diner route serves its mobile Preact entry point", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/r/phase-0");

  await expect(page.locator("#root")).toBeVisible();
  await expect(page).toHaveURL(/\/r\/phase-0$/);
});
