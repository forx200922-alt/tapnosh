import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { computeStatus } from "../admin/accounts/status";
import { addDaysToDayKey, dayKey } from "../../shared/time";
import { accounts, payments, phaseOneSchema, restaurants } from "../lib/schema";
import type { AccountPacks } from "../../shared/blocks";

export type PanelActor = { id: string; role: "owner"; accountId: string; mustChangePassword: boolean };
export type RequiredPack = "basic" | "premium" | "advanced";

export async function loadOwnedRestaurant(database: D1Database, restaurantId: string, accountId: string) {
  const db = drizzle(database, { schema: phaseOneSchema });
  return db.select({ restaurant: restaurants, account: accounts })
    .from(restaurants)
    .innerJoin(accounts, eq(restaurants.accountId, accounts.id))
    .where(and(eq(restaurants.id, restaurantId), eq(restaurants.accountId, accountId)))
    .get();
}

export async function getPanelRestaurantAccess(
  database: D1Database,
  restaurantId: string,
  accountId: string,
  requiredPack?: RequiredPack,
) {
  const joined = await loadOwnedRestaurant(database, restaurantId, accountId);
  if (joined === undefined) return { ok: false as const, code: "not_found" };
  const { restaurant, account } = joined;
  const db = drizzle(database, { schema: phaseOneSchema });
  const onetimePaid = account.plan === "onetime"
    ? await db.select({ id: payments.id }).from(payments).where(and(eq(payments.accountId, account.id), eq(payments.kind, "onetime"), isNull(payments.voidedAt))).get()
    : undefined;
  const status = computeStatus({
    plan: account.plan,
    status: account.status,
    trialEndsAt: account.trialEndsAt,
    paidUntil: account.paidUntil,
    graceDays: account.graceDays,
    leaveReason: account.leaveReason,
  }, dayKey(new Date()), onetimePaid !== undefined);
  if (!status.pageLive || !status.serverFeaturesEnabled) return { ok: false as const, code: "server_features_disabled" };
  const packs: AccountPacks = { basic: account.packBasic, premium: account.packPremium, advanced: account.packAdvanced };
  if (requiredPack !== undefined && !packs[requiredPack]) return { ok: false as const, code: "pack_required" };
  return { ok: true as const, restaurant, account, packs, status };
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
