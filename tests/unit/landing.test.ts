import { describe, expect, it } from "vitest";
import { DEFAULT_LANDING_CONTENT } from "../../src/shared/landing-defaults";
import { LandingContentSchema, LandingCtaEventSchema } from "../../src/shared/schemas/landing";
import { buildDefaultLandingContent } from "../../src/server/public/landing";

describe("Landing content schema & defaults", () => {
  it("validates DEFAULT_LANDING_CONTENT cleanly", () => {
    const parsed = LandingContentSchema.safeParse(DEFAULT_LANDING_CONTENT);
    expect(parsed.success).toBe(true);
  });

  it("contains no prices or currency references in seeded defaults", () => {
    const serialized = JSON.stringify(DEFAULT_LANDING_CONTENT);
    expect(serialized).not.toMatch(/\b(Rs\.?|PKR)\b/i);
    expect(serialized).not.toMatch(/\b(600|7,200|7200|300|800|1,000|1000)\b/);
  });

  it("rejects unsafe Craftivance and WhatsApp URLs", () => {
    const badCraftivance = {
      ...DEFAULT_LANDING_CONTENT,
      footer: { ...DEFAULT_LANDING_CONTENT.footer, craftivanceUrl: "javascript:alert(1)" },
    };
    expect(LandingContentSchema.safeParse(badCraftivance).success).toBe(false);

    const badWhatsappHost = {
      ...DEFAULT_LANDING_CONTENT,
      contact: { ...DEFAULT_LANDING_CONTENT.contact, whatsappUrl: "https://evil.example/923001112233" },
    };
    expect(LandingContentSchema.safeParse(badWhatsappHost).success).toBe(false);
  });

  it("rejects invalid sectionOrder", () => {
    const badOrder = {
      ...DEFAULT_LANDING_CONTENT,
      sectionOrder: ["howItWorks", "howItWorks", "features", "whyLoveIt", "getStarted", "faq"],
    };
    expect(LandingContentSchema.safeParse(badOrder).success).toBe(false);
  });

  it("validates CTA event keys", () => {
    expect(LandingCtaEventSchema.safeParse({ cta: "whatsapp" }).success).toBe(true);
    expect(LandingCtaEventSchema.safeParse({ cta: "trial" }).success).toBe(true);
    expect(LandingCtaEventSchema.safeParse({ cta: "other" }).success).toBe(false);
  });

  it("builds WhatsApp URLs from TAPNOSH_WHATSAPP env", () => {
    const built = buildDefaultLandingContent({ TAPNOSH_WHATSAPP: "0300-9998877".replace(/^0/, "92") });
    expect(built.contact.whatsappUrl).toBe("https://wa.me/923009998877");
    expect(built.contact.trialWhatsappUrl).toContain("https://wa.me/923009998877?text=");
  });
});
