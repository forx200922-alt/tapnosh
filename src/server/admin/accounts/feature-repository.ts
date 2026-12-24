import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import { accountAddons, accountFeatureOverrides, accounts, phaseOneSchema } from "../../lib/schema";
import { FeatureKeySchema, getEnabledFeatures, type FeatureKey } from "../../../shared/entitlements";

export async function loadAccountFeatureSelection(database: D1Database, accountId: string): Promise<{ addons: FeatureKey[]; purchased: FeatureKey[]; disabled: FeatureKey[] }> {
  const db = drizzle(database, { schema: phaseOneSchema });
  const [addonRows, overrideRows] = await Promise.all([
    db.select({ featureKey: accountAddons.featureKey, active: accountAddons.active }).from(accountAddons).where(eq(accountAddons.accountId, accountId)).all(),
    db.select({ featureKey: accountFeatureOverrides.featureKey, enabled: accountFeatureOverrides.enabled }).from(accountFeatureOverrides).where(eq(accountFeatureOverrides.accountId, accountId)).all(),
  ]);
  return {
    addons: addonRows.flatMap(({ featureKey, active }) => { const parsed = FeatureKeySchema.safeParse(featureKey); return parsed.success && active ? [parsed.data] : []; }),
    purchased: addonRows.flatMap(({ featureKey }) => { const parsed = FeatureKeySchema.safeParse(featureKey); return parsed.success ? [parsed.data] : []; }),
    disabled: overrideRows.flatMap(({ featureKey, enabled }) => { const parsed = FeatureKeySchema.safeParse(featureKey); return parsed.success && !enabled ? [parsed.data] : []; }),
  };
}

export async function loadEnabledAccountFeatures(database: D1Database, account: typeof accounts.$inferSelect): Promise<ReadonlySet<FeatureKey>> {
  const selection = await loadAccountFeatureSelection(database, account.id);
  return getEnabledFeatures({
    packs: { basic: account.packBasic, premium: account.packPremium, advanced: account.packAdvanced },
    all_features: account.allFeatures, ...selection,
  });
}
