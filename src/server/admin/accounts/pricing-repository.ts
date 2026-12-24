import { z } from "zod";
import { FEATURE_BLOCKS } from "../../../shared/blocks";
import { pricing, PricingSchema } from "../../../config/pricing";
import { BILLING_DEFAULT_TRIAL_DAYS } from "../../../shared/constants";

const LegacyPricesSchema = z.object({
  monthly_card_rs: z.number().int().positive(),
  yearly_card_rs: z.number().int().positive(),
  basic_pack_rs: z.number().int().positive(),
  premium_pack_rs: z.number().int().positive(),
  advanced_pack_rs: z.number().int().positive(),
});
const AddonPricesSchema = z.record(z.enum(FEATURE_BLOCKS), z.number().int().positive().nullable());

function decode(value: string | undefined): unknown {
  if (value === undefined) return null;
  try { return JSON.parse(value) as unknown; } catch { return null; }
}

export async function loadPricingSettings(database: D1Database): Promise<z.infer<typeof PricingSchema>> {
  const result = await database.prepare("SELECT key, value FROM settings WHERE key IN ('prices', 'addon_prices', 'every_feature_price_rs')")
    .all<{ key: string; value: string }>();
  const values = new Map((result.results ?? []).map(({ key, value }) => [key, value]));
  const legacy = LegacyPricesSchema.safeParse(decode(values.get("prices")));
  const addons = AddonPricesSchema.safeParse(decode(values.get("addon_prices")));
  const everyFeature = z.number().int().positive().nullable().safeParse(decode(values.get("every_feature_price_rs")));
  return PricingSchema.parse({
    ...pricing,
    base: legacy.success ? { monthlyPerCard: legacy.data.monthly_card_rs, yearlyPerCard: legacy.data.yearly_card_rs } : pricing.base,
    packs: legacy.success ? { basic: legacy.data.basic_pack_rs, premium: legacy.data.premium_pack_rs, advanced: legacy.data.advanced_pack_rs } : pricing.packs,
    addons: { ...pricing.addons, ...(addons.success ? addons.data : {}) },
    everyFeature: everyFeature.success ? everyFeature.data : pricing.everyFeature,
  });
}

export async function loadTrialDays(database: D1Database): Promise<number> {
  const row = await database.prepare("SELECT value FROM settings WHERE key='trial_days'").first<{ value: string }>();
  return z.number().int().min(0).max(90).safeParse(decode(row?.value)).data ?? BILLING_DEFAULT_TRIAL_DAYS;
}
