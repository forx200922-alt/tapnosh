import { expect, test } from "@playwright/test";
import { DEFAULT_LANDING_CONTENT } from "../../src/shared/landing-defaults";

test("landing page loads on mobile, has no sign-in or prices, and wires CTAs + Craftivance link", async ({ page }) => {
  await page.route("**/api/public/landing", (route) =>
    route.fulfill({ json: { data: DEFAULT_LANDING_CONTENT } }),
  );
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");

  // No sign-in or panel login links
  await expect(page.locator('a[href="/panel"], a[href="/login"], a[href="/admin"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: /sign in|panel login/i })).toHaveCount(0);

  // No prices or currency text anywhere on the public page
  const bodyText = await page.evaluate(() => document.body.innerText);
  expect(bodyText).not.toMatch(/\b(Rs\.?|PKR)\b/i);

  // No horizontal overflow
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // CTA links
  const trialCta = page.locator(".lp-sticky-primary");
  await expect(trialCta).toHaveAttribute("href", DEFAULT_LANDING_CONTENT.contact.trialWhatsappUrl);
  await expect(trialCta).toHaveAttribute("target", "_blank");

  const whatsappCta = page.locator(".lp-sticky-whatsapp");
  await expect(whatsappCta).toHaveAttribute("href", DEFAULT_LANDING_CONTENT.contact.whatsappUrl);

  // Craftivance footer link
  const craftivanceLink = page.locator(".lp-craftivance-link");
  await expect(craftivanceLink).toHaveText("Craftivance");
  await expect(craftivanceLink).toHaveAttribute("href", "https://www.instagram.com/craftivance/");
  await expect(craftivanceLink).toHaveAttribute("target", "_blank");
  await expect(craftivanceLink).toHaveAttribute("rel", /noopener/);
});

test("landing page respects prefers-reduced-motion with static stacked story", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/public/landing", (route) =>
    route.fulfill({ json: { data: DEFAULT_LANDING_CONTENT } }),
  );
  await page.goto("/");

  await expect(page.locator(".lp-story-static")).toBeVisible();
  await expect(page.locator(".story-pinned-section")).toHaveCount(0);
});

test("feature cards lift on hover and respect reduced motion", async ({ page }) => {
  await page.route("**/api/public/landing", (route) =>
    route.fulfill({ json: { data: DEFAULT_LANDING_CONTENT } }),
  );
  await page.goto("/#features");
  const card = page.locator(".lp-feature-card").first();
  await expect(card.locator(".lp-feature-art")).toBeVisible();
  await card.hover();
  await expect(card).not.toHaveCSS("transform", "none");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(card).toHaveCSS("transform", "none");
});
