import { expect, test } from "@playwright/test";

async function signInAsOwner(page: import("@playwright/test").Page) {
  const origin = new URL(process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:8787").origin;
  const response = await page.request.post("/api/auth/login", {
    headers: { Origin: origin },
    data: { username: "changes01owner", password: "Changes01-owner-local-test-only" },
  });
  expect(response.ok()).toBe(true);
}

test("picture menu uploads, orders, removes, and exposes the Help contact action", async ({ page }) => {
  await signInAsOwner(page);
  const picMenuApi = "/api/panel/restaurants/01J00000000000000000000002/pic-menu";
  const origin = new URL(process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:8787").origin;
  const existingResponse = await page.request.get(picMenuApi);
  expect(existingResponse.ok()).toBe(true);
  const existingItems = (await existingResponse.json()) as { data: { items: Array<{ id: string }> } };
  for (const item of existingItems.data.items) {
    const removed = await page.request.delete(`${picMenuApi}/${encodeURIComponent(item.id)}`, { headers: { Origin: origin } });
    expect(removed.ok()).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/panel/");
  const help = page.getByRole("link", { name: /Help and contact/ });
  await expect(help).toHaveAttribute("href", /restaurant_id=/);
  expect(await help.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");

  await page.locator(".panel-mobile-tabbar").getByRole("button", { name: "Picture Menu" }).click();
  await page.getByRole("button", { name: "Digital Picture Menu" }).click();
  const display = page.getByRole("combobox", { name: "Menu display" });
  if (await display.inputValue() !== "picture") {
    await display.selectOption("picture");
    const modeSaved = page.waitForResponse((response) => response.url().endsWith("/menu-mode") && response.request().method() === "PUT");
    await page.getByRole("button", { name: "Save changes" }).click();
    expect((await modeSaved).ok()).toBe(true);
  }
  const panel = page.locator(".panel-pic-menu");
  await expect(panel.locator(".panel-pic-empty")).toBeVisible();

  const image = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200; canvas.height = 1600;
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("Canvas is unavailable");
    context.fillStyle = "#D99A2B"; context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png").split(",")[1] ?? "";
  });
  const uploadOne = async (color: string) => {
    const base64 = await page.evaluate((fill) => {
      const canvas = document.createElement("canvas"); canvas.width = 1200; canvas.height = 1600;
      const context = canvas.getContext("2d"); if (context === null) throw new Error("Canvas is unavailable");
      context.fillStyle = fill; context.fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/png").split(",")[1] ?? "";
    }, color);
    const responsePromise = page.waitForResponse((response) => response.url().endsWith("/pic-menu") && response.request().method() === "POST");
    await panel.locator('input[type="file"]').setInputFiles({ name: "menu-page.png", mimeType: "image/png", buffer: Buffer.from(base64, "base64") });
    expect((await responsePromise).status()).toBe(201);
  };
  expect(image.length).toBeGreaterThan(0);
  await uploadOne("#D99A2B");
  await expect(panel.locator(".panel-pic-item")).toHaveCount(1);
  await uploadOne("#0E1A2B");
  await expect(panel.locator(".panel-pic-item")).toHaveCount(2);
  await expect(panel.locator(".panel-pic-count")).toContainText("2");

  const reorder = page.waitForResponse((response) => response.url().endsWith("/pic-menu/reorder") && response.request().method() === "POST");
  await panel.locator(".panel-pic-item").first().getByRole("button", { name: "Move down" }).click();
  const reordered = await reorder;
  expect(reordered.ok()).toBe(true);
  const order = reordered.request().postDataJSON() as { ids: string[] };
  expect(order.ids).toHaveLength(2);

  const remove = page.waitForResponse((response) => response.url().includes("/pic-menu/") && response.request().method() === "DELETE");
  await panel.locator(".panel-pic-item").first().getByRole("button", { name: "Remove menu photo" }).click();
  expect((await remove).ok()).toBe(true);
  await expect(panel.locator(".panel-pic-item")).toHaveCount(1);
});
