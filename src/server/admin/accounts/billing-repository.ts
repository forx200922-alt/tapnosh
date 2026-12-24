import { drizzle } from "drizzle-orm/d1";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { accounts, payments, phaseOneSchema, settings } from "../../lib/schema";
import { dayKey } from "../../../shared/time";
import { BillingPeriodModeSchema, deriveBillingState, type BillingPeriod, type BillingSettings, type BillingState } from "./billing-engine";

const DaysSchema = z.number().int().min(0).max(90);
const FixedDaysSchema = z.union([z.literal(29), z.literal(30), z.literal(31)]);
const BooleanSchema = z.boolean();
const settingKeys = ["billing_period_mode", "billing_period_days", "billing_grace_days", "billing_auto_block", "billing_allow_advance"] as const;

function decoded(raw: unknown): unknown {
  if (typeof raw !== "string") return raw;
  try { return JSON.parse(raw); } catch { return null; }
}

export async function loadBillingSettings(database: D1Database): Promise<BillingSettings> {
  const db = drizzle(database, { schema: phaseOneSchema });
  const rows = await db.select({ key: settings.key, value: settings.value }).from(settings).all();
  const values = new Map(rows.filter((row) => settingKeys.includes(row.key as typeof settingKeys[number])).map((row) => [row.key, decoded(row.value)]));
  return {
    mode: BillingPeriodModeSchema.safeParse(values.get("billing_period_mode")).data ?? "anniversary",
    fixedDays: FixedDaysSchema.safeParse(values.get("billing_period_days")).data ?? 30,
    graceDays: DaysSchema.safeParse(values.get("billing_grace_days")).data ?? 7,
    autoBlock: BooleanSchema.safeParse(values.get("billing_auto_block")).data ?? true,
    allowAdvance: BooleanSchema.safeParse(values.get("billing_allow_advance")).data ?? true,
  };
}

export async function loadAccountPeriods(database: D1Database, accountId: string): Promise<BillingPeriod[]> {
  const db = drizzle(database, { schema: phaseOneSchema });
  const rows = await db.select({ periodStart: payments.periodStart, periodEnd: payments.periodEnd, voidedAt: payments.voidedAt, amountRs: payments.amountRs })
    .from(payments).where(eq(payments.accountId, accountId)).all();
  return rows.flatMap((row) => row.periodStart !== null && row.periodEnd !== null
    ? [{ periodStart: row.periodStart, periodEnd: row.periodEnd, voidedAt: row.voidedAt?.getTime() ?? null, amountRs: row.amountRs }] : []);
}

export async function accountBillingSnapshot(database: D1Database, account: typeof accounts.$inferSelect, today = dayKey(new Date())): Promise<BillingState> {
  const [periods, billingSettings] = await Promise.all([loadAccountPeriods(database, account.id), loadBillingSettings(database)]);
  const db = drizzle(database, { schema: phaseOneSchema });
  const onetime = account.plan === "onetime" ? await db.select({ id: payments.id }).from(payments)
    .where(and(eq(payments.accountId, account.id), eq(payments.kind, "onetime"), isNull(payments.voidedAt))).all() : [];
  const hasOnetimePayment = account.plan === "onetime" && onetime.length > 0;
  return deriveBillingState({
    plan: account.plan,
    handoverOn: account.handoverOn ?? dayKey(account.startedAt),
    trialEnabled: account.trialEnabled,
    trialEndsAt: account.trialEndsAt,
    manualPaused: account.manualPaused,
    cancelsAtEnd: account.leaveReason !== null,
  }, periods, today, billingSettings, hasOnetimePayment);
}

export async function billingSnapshotByAccountId(database: D1Database, accountId: string, today = dayKey(new Date())): Promise<BillingState | null> {
  const db = drizzle(database, { schema: phaseOneSchema });
  const account = await db.select().from(accounts).where(eq(accounts.id, accountId)).get();
  return account === undefined ? null : accountBillingSnapshot(database, account, today);
}
