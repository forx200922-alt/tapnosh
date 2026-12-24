import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { accountBillingSnapshot } from "../admin/accounts/billing-repository";
import { addDaysToDayKey, dayKey } from "../../shared/time";
import { accounts, phaseOneSchema, restaurants } from "../lib/schema";
import type { AccountPacks } from "../../shared/blocks";
import { loadEnabledAccountFeatures } from "../admin/accounts/feature-repository";
import type { FeatureKey } from "../../shared/entitlements";

export type PanelActor = { id: string; role: "owner"; accountId: string; mustChangePassword: boolean };
export type RequiredPack = "basic" | "premium" | "advanced";

export async function loadOwnedRestaurant(database: D1Database, restaurantId: string, accountId: string) {
  const db = drizzle(database, { schema: phaseOneSchema });
  return db.select({ restaurant: restaurants, account: accounts })
    .from(restaurants)
    .innerJoin(accounts, eq(restaurants.accountId, accounts.id))
    .where(and(eq(restaurants.id, restaurantId), eq(restaurants.accountId, accountId), isNull(restaurants.deletedAt)))
    .get();
}

export async function getPanelRestaurantAccess(
  database: D1Database,
  restaurantId: string,
  accountId: string,
  requiredPack?: RequiredPack | FeatureKey,
) {
  const joined = await loadOwnedRestaurant(database, restaurantId, accountId);
  if (joined === undefined) return { ok: false as const, code: "not_found" };
  const { restaurant, account } = joined;
  const status = await accountBillingSnapshot(database, account);
  if (status.status === "blocked" || status.status === "paused_manual" || account.plan === "onetime") return { ok: false as const, code: "server_features_disabled" };
  const packs: AccountPacks = { basic: account.packBasic, premium: account.packPremium, advanced: account.packAdvanced };
  const features = await loadEnabledAccountFeatures(database, account);
  if (requiredPack !== undefined && (requiredPack === "basic" || requiredPack === "premium" || requiredPack === "advanced" ? !packs[requiredPack] : !features.has(requiredPack))) return { ok: false as const, code: "pack_required" };
  return { ok: true as const, restaurant, account, packs, features, status };
}

export function isRestaurantKeyOwned(key: string, restaurantId: string, kind: string, width: 480 | 960): boolean {
  return key.startsWith(`restaurants/${restaurantId}/${kind}/`)
    && new RegExp(`-${width}\\.webp$`, "u").test(key);
}

export function dayStartUtc(day: string): number {
  return Date.parse(`${day}T00:00:00+05:00`);
}

export function startDayForRange(range: 7 | 30): string {
  return addDaysToDayKey(dayKey(new Date()), -(range - 1));
}
