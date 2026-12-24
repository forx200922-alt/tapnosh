export const FEATURE_BLOCKS = [
  "google_review",
  "wifi",
  "pic_menu",
  "menu",
  "deals",
  "find_your_taste",
  "daily_spin",
  "daily_challenge",
  "table_trivia",
  "games",
  "kids_corner",
  "testimonials",
  "split_bill",
  "payment_details",
  "feedback",
] as const;

export type FeatureBlock = (typeof FEATURE_BLOCKS)[number];
export type BlockSetting = { key: FeatureBlock; enabled: boolean };
export type AccountPacks = { basic: boolean; premium: boolean; advanced: boolean };

export const DEFAULT_BLOCKS: readonly BlockSetting[] = FEATURE_BLOCKS.map((key) => ({ key, enabled: key === "google_review" }));

export function blockAllowedByPacks(block: FeatureBlock, packs: AccountPacks): boolean {
  switch (block) {
    case "google_review": return true;
    case "wifi": case "pic_menu": case "feedback": return packs.basic;
    case "menu": case "find_your_taste": case "deals": case "testimonials": case "split_bill": case "payment_details": return packs.premium;
    case "games": case "kids_corner": return packs.premium || packs.advanced;
    case "daily_spin": case "daily_challenge": case "table_trivia": return packs.advanced;
  }
}

export function filterBlocks(blocks: readonly BlockSetting[], packs: AccountPacks, hasActiveDeals = true): BlockSetting[] {
  const seen = new Set<FeatureBlock>();
  return blocks.filter(({ key, enabled }) => {
    if (!enabled || !FEATURE_BLOCKS.includes(key) || seen.has(key) || !blockAllowedByPacks(key, packs)) return false;
    if (key === "deals" && !hasActiveDeals) return false;
    if (key === "pic_menu" && packs.premium && packs.basic && blocks.some((block) => block.key === "menu" && block.enabled)) return false;
    seen.add(key);
    return true;
  });
}

export function normaliseBlocks(input: unknown): BlockSetting[] {
  if (!Array.isArray(input)) return DEFAULT_BLOCKS.map((item) => ({ ...item }));
  const seen = new Set<FeatureBlock>();
  const result: BlockSetting[] = [];
  for (const value of input) {
    if (typeof value !== "object" || value === null || !("key" in value) || !("enabled" in value)) continue;
    const item = value as { key: unknown; enabled: unknown };
    if (typeof item.key !== "string" || !FEATURE_BLOCKS.includes(item.key as FeatureBlock) || typeof item.enabled !== "boolean") continue;
    if (seen.has(item.key as FeatureBlock)) continue;
    seen.add(item.key as FeatureBlock);
    result.push({ key: item.key as FeatureBlock, enabled: item.enabled });
  }
  return result;
}

export function completeBlocks(input: unknown): BlockSetting[] {
  const existing = normaliseBlocks(input);
  const enabled = new Map(existing.map((item) => [item.key, item.enabled]));
  const ordered = existing.map((item) => item.key);
  for (const key of FEATURE_BLOCKS) if (!ordered.includes(key)) ordered.push(key);
  return ordered.map((key) => ({ key, enabled: enabled.get(key) ?? false }));
}
