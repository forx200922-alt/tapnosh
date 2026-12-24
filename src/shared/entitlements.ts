import { z } from "zod";
import { FEATURE_BLOCKS, normaliseBlocks, type AccountPacks, type BlockSetting } from "./blocks";

export const FeatureKeySchema = z.enum(FEATURE_BLOCKS);
export type FeatureKey = z.infer<typeof FeatureKeySchema>;
export const MenuModeSchema = z.enum(["picture", "digital"]);
export type MenuMode = z.infer<typeof MenuModeSchema>;
export type FeatureAccount = { packs: AccountPacks; all_features: boolean; addons: readonly FeatureKey[]; disabled?: readonly FeatureKey[] };
export function getEnabledFeatures(account: FeatureAccount): ReadonlySet<FeatureKey> {
  if (account.all_features) return new Set(FEATURE_BLOCKS.filter((key) => !account.disabled?.includes(key)));
  const enabled = new Set<FeatureKey>(["google_review"]);
  const add = (keys: readonly FeatureKey[]) => keys.forEach((key) => enabled.add(key));
  if (account.packs.basic) add(["wifi", "pic_menu", "feedback"]);
  if (account.packs.premium) add(["menu", "find_your_taste", "deals", "testimonials", "split_bill", "payment_details", "games", "kids_corner"]);
  if (account.packs.advanced) add(["daily_spin", "daily_challenge", "table_trivia", "games", "kids_corner"]);
  for (const key of account.addons) enabled.add(FeatureKeySchema.parse(key));
  for (const key of account.disabled ?? []) enabled.delete(FeatureKeySchema.parse(key));
  return enabled;
}

export function selectEntitledBlocks(blocks: unknown, enabledFeatures: ReadonlySet<FeatureKey>, hasActiveDeals = true): BlockSetting[] {
  return normaliseBlocks(blocks).filter(({ key, enabled }) => enabled
    && enabledFeatures.has(key)
    && (key !== "deals" || hasActiveDeals));
}

export function filterMenuModeBlocks(blocks: readonly BlockSetting[], mode: MenuMode): BlockSetting[] {
  return blocks.filter(({ key }) => mode === "picture" ? key !== "menu" && key !== "find_your_taste" : key !== "pic_menu");
}

export function statusForBilling(status: "trial" | "active" | "unpaid" | "paused" | "cancelled"): "trial" | "active" | "due" | "overdue" | "paused" {
  if (status === "unpaid") return "due";
  if (status === "cancelled") return "paused";
  return status;
}
