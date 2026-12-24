import { z } from "zod";
import { FEATURE_BLOCKS } from "../shared/blocks";
import { ADDON_PRICE_DEFAULTS, PRICING_DEFAULTS } from "../shared/constants";

export const PricingSchema = z.strictObject({
  base: z.strictObject({ monthlyPerCard: z.number().int().positive(), yearlyPerCard: z.number().int().positive() }),
  packs: z.strictObject({ basic: z.number().int().positive(), premium: z.number().int().positive(), advanced: z.number().int().positive() }),
  everyFeature: z.number().int().positive().nullable(),
  addons: z.record(z.enum(FEATURE_BLOCKS), z.number().int().positive().nullable()),
});
export type Pricing = z.infer<typeof PricingSchema>;
export const pricing = PricingSchema.parse({ ...PRICING_DEFAULTS, addons: Object.fromEntries(FEATURE_BLOCKS.map((feature) => [feature, ADDON_PRICE_DEFAULTS[feature as keyof typeof ADDON_PRICE_DEFAULTS] ?? null])) });
