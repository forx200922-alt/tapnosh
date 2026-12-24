import { z } from "zod";

export const LANDING_SECTION_KEYS = [
  "howItWorks",
  "features",
  "whyLoveIt",
  "getStarted",
  "faq",
  "finalCta",
] as const;

export type LandingSectionKey = (typeof LANDING_SECTION_KEYS)[number];

export const LANDING_ICON_KEYS = [
  "nfc",
  "tap",
  "smartphone",
  "palette",
  "utensils",
  "star",
  "gamepad",
  "gift",
  "wifi",
  "sparkles",
  "trending",
  "refresh",
  "sliders",
  "users",
] as const;

export type LandingIconKey = (typeof LANDING_ICON_KEYS)[number];

function isSafeHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isSafeWhatsappUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return false;
    return parsed.hostname === "wa.me" || parsed.hostname === "api.whatsapp.com";
  } catch {
    return false;
  }
}

const PlainText = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max);

export const HttpsUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(isSafeHttpsUrl, { message: "Must be a valid https:// URL" });

export const WhatsappUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(isSafeWhatsappUrl, { message: "Must be a valid https://wa.me/ or https://api.whatsapp.com/ URL" });

export const LandingStepSchema = z.strictObject({
  number: PlainText(10),
  title: PlainText(80),
  description: PlainText(240),
  icon: z.enum(LANDING_ICON_KEYS),
});

export const LandingFeatureCardSchema = z.strictObject({
  id: PlainText(40),
  title: PlainText(80),
  benefit: PlainText(220),
  icon: z.enum(LANDING_ICON_KEYS),
});

export const LandingWhyCardSchema = z.strictObject({
  id: PlainText(40),
  title: PlainText(80),
  description: PlainText(240),
  icon: z.enum(LANDING_ICON_KEYS),
});

export const LandingFaqItemSchema = z.strictObject({
  id: PlainText(40),
  question: PlainText(160),
  answer: PlainText(500),
});

export const LandingContentSchema = z.strictObject({
  hero: z.strictObject({
    kicker: PlainText(80),
    headline: PlainText(120),
    subheadline: PlainText(200),
    primaryCtaLabel: PlainText(48),
    secondaryCtaLabel: PlainText(48),
    cardTagline: PlainText(60),
    cardTableLabel: PlainText(30),
    demoRestaurantName: PlainText(60),
    demoRestaurantTagline: PlainText(80),
    demoButtons: z.array(PlainText(40)).min(3).max(6),
    demoCoverKey: z.string().trim().max(200).nullable(),
    demoLogoKey: z.string().trim().max(200).nullable(),
  }),
  howItWorks: z.strictObject({
    enabled: z.boolean(),
    title: PlainText(100),
    subtitle: PlainText(220),
    steps: z.array(LandingStepSchema).min(3).max(4),
  }),
  features: z.strictObject({
    enabled: z.boolean(),
    title: PlainText(100),
    subtitle: PlainText(220),
    items: z.array(LandingFeatureCardSchema).min(1).max(12),
  }),
  whyLoveIt: z.strictObject({
    enabled: z.boolean(),
    title: PlainText(100),
    subtitle: PlainText(220),
    items: z.array(LandingWhyCardSchema).min(1).max(8),
  }),
  getStarted: z.strictObject({
    enabled: z.boolean(),
    title: PlainText(100),
    subtitle: PlainText(280),
    primaryCtaLabel: PlainText(48),
    secondaryCtaLabel: PlainText(48),
    note: PlainText(160),
  }),
  faq: z.strictObject({
    enabled: z.boolean(),
    title: PlainText(100),
    subtitle: PlainText(220),
    items: z.array(LandingFaqItemSchema).min(1).max(12),
  }),
  finalCta: z.strictObject({
    enabled: z.boolean(),
    title: PlainText(100),
    subtitle: PlainText(220),
    primaryCtaLabel: PlainText(48),
    secondaryCtaLabel: PlainText(48),
  }),
  contact: z.strictObject({
    whatsappNumber: z.string().trim().regex(/^\+?\d{10,15}$/, "Enter 10 to 15 digits"),
    whatsappUrl: WhatsappUrlSchema,
    trialWhatsappUrl: WhatsappUrlSchema,
    stickyCtaLabel: PlainText(48),
    stickyWhatsappLabel: PlainText(32),
  }),
  footer: z.strictObject({
    copyrightText: PlainText(80),
    poweredByPrefix: PlainText(40),
    craftivanceLabel: PlainText(40),
    craftivanceUrl: HttpsUrlSchema,
  }),
  sectionOrder: z
    .array(z.enum(LANDING_SECTION_KEYS))
    .length(LANDING_SECTION_KEYS.length)
    .refine((items) => new Set(items).size === LANDING_SECTION_KEYS.length, {
      message: "Section order must contain each section once",
    }),
  seo: z.strictObject({
    title: PlainText(90),
    description: PlainText(180),
  }),
});

export type LandingContent = z.infer<typeof LandingContentSchema>;

export const LandingCtaEventSchema = z.strictObject({
  cta: z.enum(["whatsapp", "trial"]),
});

export type LandingCtaEvent = z.infer<typeof LandingCtaEventSchema>;
