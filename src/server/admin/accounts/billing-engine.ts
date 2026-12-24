import { z } from "zod";
import { addCalendarMonthsClamped, addDaysToDayKey, dayNumber, firstDayOfMonth, lastDayOfMonth } from "../../../shared/time";
import { BILLING_MAX_ADVANCE_MONTHS } from "../../../shared/constants";

export const BillingPeriodModeSchema = z.enum(["anniversary", "calendar_month", "fixed_days"]);
export const BillingMethodSchema = z.enum(["cash", "bank", "easypaisa", "jazzcash", "other", "adjustment"]);
export const MarkPaidSchema = z.strictObject({
  from_month: z.string().regex(/^\d{4}-\d{2}$/),
  months: z.number().int().min(1).max(BILLING_MAX_ADVANCE_MONTHS),
  amount_rs: z.number().int().nonnegative(),
  method: BillingMethodSchema,
  paid_on: z.string().refine((value) => { try { dayNumber(value); return true; } catch { return false; } }),
  note: z.string().trim().max(500).optional(),
});
export type BillingPeriod = { periodStart: string; periodEnd: string; voidedAt: number | null; amountRs: number };
export type BillingAccount = { plan: "monthly" | "yearly" | "onetime"; handoverOn: string; trialEnabled: boolean; trialEndsAt: string; manualPaused: boolean; cancelsAtEnd?: boolean };
export type BillingSettings = { graceDays: number; autoBlock: boolean; mode: z.infer<typeof BillingPeriodModeSchema>; fixedDays: 29 | 30 | 31; allowAdvance?: boolean };
export type BillingState = { status: "trial" | "active" | "grace" | "blocked" | "one_time" | "paused_manual"; paidUntil: string | null; dueDate: string | null; blockedFrom: string | null; daysRemaining: number };

export function monthlyDueDate(cardHandoverOn: string, monthOffset: number): string {
  if (!Number.isInteger(monthOffset) || monthOffset < 0) throw new RangeError("month offset must be non-negative");
  return addCalendarMonthsClamped(cardHandoverOn, monthOffset);
}

export function advancePaymentAllowed(fromMonth: string, months: number, dueDate: string, allowAdvance: boolean): boolean {
  if (allowAdvance) return true;
  return months === 1 && fromMonth <= dueDate.slice(0, 7);
}

export function deriveBillingState(account: BillingAccount, periods: readonly BillingPeriod[], today: string, settings: BillingSettings, hasOnetimePayment = false): BillingState {
  dayNumber(today); dayNumber(account.trialEndsAt); dayNumber(account.handoverOn);
  if (!Number.isInteger(settings.graceDays) || settings.graceDays < 0) throw new RangeError("grace days must be non-negative");
  const lastPayment = periods.filter((period) => period.voidedAt === null).map((period) => period.periodEnd).sort().at(-1) ?? null;
  if (account.manualPaused) return { status: "paused_manual", paidUntil: lastPayment, dueDate: lastPayment === null ? null : addDaysToDayKey(lastPayment, 1), blockedFrom: null, daysRemaining: 0 };
  if (account.plan === "onetime" && hasOnetimePayment) return { status: "one_time", paidUntil: null, dueDate: null, blockedFrom: null, daysRemaining: 0 };
  const trialLive = lastPayment === null && account.trialEnabled && today <= account.trialEndsAt;
  const paidUntil = lastPayment ?? (account.trialEnabled ? account.trialEndsAt : null);
  const dueDate = lastPayment === null ? (account.trialEnabled ? addDaysToDayKey(account.trialEndsAt, 1) : account.handoverOn) : addDaysToDayKey(lastPayment, 1);
  // The owner-facing renewal example keeps service live through due date + graceDays.
  const blockedFrom = addDaysToDayKey(dueDate, settings.graceDays + 1);
  const daysRemaining = paidUntil === null ? 0 : dayNumber(paidUntil) - dayNumber(today);
  if (account.cancelsAtEnd && (lastPayment === null || today > lastPayment)) return { status: "blocked", paidUntil, dueDate, blockedFrom: dueDate, daysRemaining };
  if (trialLive) return { status: "trial", paidUntil, dueDate, blockedFrom, daysRemaining };
  if (lastPayment !== null && today <= lastPayment) return { status: "active", paidUntil, dueDate, blockedFrom, daysRemaining };
  if (!settings.autoBlock || today < blockedFrom) return { status: "grace", paidUntil, dueDate, blockedFrom, daysRemaining };
  return { status: "blocked", paidUntil, dueDate, blockedFrom, daysRemaining };
}

export function createBillingPeriods(input: {
  plan: "monthly" | "yearly"; fromMonth: string; months: number; mode: z.infer<typeof BillingPeriodModeSchema>;
  fixedDays: 29 | 30 | 31; existing: readonly BillingPeriod[]; startDate: string; amountRs: number;
}): Array<{ periodStart: string; periodEnd: string; amountRs: number }> {
  const first = firstDayOfMonth(input.fromMonth);
  dayNumber(input.startDate);
  if (!Number.isInteger(input.months) || input.months < 1 || input.months > BILLING_MAX_ADVANCE_MONTHS) throw new RangeError("invalid number of months");
  if (!Number.isSafeInteger(input.amountRs) || input.amountRs < 0) throw new RangeError("invalid payment amount");
  if (input.plan === "yearly" && input.months !== 1) throw new RangeError("yearly payment covers one year");
  const active = input.existing.filter((period) => period.voidedAt === null);
  const created: Array<{ periodStart: string; periodEnd: string; amountRs: number }> = [];
  for (let index = 0; index < input.months; index += 1) {
    const requested = addCalendarMonthsClamped(first, index);
    const previousEnd = [...active, ...created.map((period) => ({ ...period, voidedAt: null }))].map((period) => period.periodEnd).sort().at(-1);
    const anchorMonth = input.startDate.slice(0, 7);
    const anchorYear = Number(anchorMonth.slice(0, 4)), anchorPart = Number(anchorMonth.slice(5, 7));
    const requestYear = Number(requested.slice(0, 4)), requestPart = Number(requested.slice(5, 7));
    const offset = (requestYear - anchorYear) * 12 + requestPart - anchorPart;
    if (input.mode === "anniversary" && offset < 0) throw new RangeError("payment month precedes card handover");
    const periodStart = input.mode === "calendar_month" ? requested
      : input.mode === "anniversary" ? monthlyDueDate(input.startDate, offset)
      : previousEnd ? addDaysToDayKey(previousEnd, 1) : input.startDate;
    const periodEnd = input.mode === "anniversary"
      ? addDaysToDayKey(monthlyDueDate(input.startDate, offset + (input.plan === "yearly" ? 12 : 1)), -1)
      : input.mode === "calendar_month" || input.plan === "yearly"
        ? addDaysToDayKey(addCalendarMonthsClamped(periodStart, input.plan === "yearly" ? 12 : 1), -1)
        : addDaysToDayKey(periodStart, input.fixedDays - 1);
    if (input.mode === "calendar_month" && input.plan === "monthly" && periodEnd !== lastDayOfMonth(requested.slice(0, 7))) throw new RangeError("invalid calendar period");
    if (active.some((period) => period.periodStart <= periodEnd && period.periodEnd >= periodStart) || created.some((period) => period.periodStart <= periodEnd && period.periodEnd >= periodStart)) {
      throw new RangeError("payment period overlaps an existing payment");
    }
    const amountRs = Math.floor(input.amountRs / input.months) + (index < input.amountRs % input.months ? 1 : 0);
    created.push({ periodStart, periodEnd, amountRs });
  }
  return created;
}
