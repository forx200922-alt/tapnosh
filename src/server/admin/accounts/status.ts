import { addDaysToDayKey, dayNumber } from "../../../shared/time";

export type Plan = "monthly" | "yearly" | "onetime";
export type AccountStatus = "trial" | "active" | "unpaid" | "paused" | "cancelled";
export type BillingStatus = "trial" | "active" | "due" | "overdue" | "paused";

export type AccountStatusInput = {
  plan: Plan;
  status: AccountStatus;
  trialEndsAt: string;
  paidUntil: string | null;
  graceDays: number;
  leaveReason: string | null;
};

export type ComputedAccountStatus = {
  status: AccountStatus;
  pageLive: boolean;
  serverFeaturesEnabled: boolean;
};

export function computeStatus(
  account: AccountStatusInput,
  todayKey: string,
  hasOnetimePayment = false,
): ComputedAccountStatus {
  dayNumber(todayKey);
  dayNumber(account.trialEndsAt);
  if (account.paidUntil !== null) dayNumber(account.paidUntil);
  if (!Number.isInteger(account.graceDays) || account.graceDays < 0) {
    throw new RangeError("graceDays must be a non-negative integer");
  }

  if (account.plan === "onetime") {
    if (hasOnetimePayment) return result("active", account.plan);
    return todayKey <= account.trialEndsAt ? result("trial", account.plan) : result("paused", account.plan);
  }

  if (account.status === "cancelled") return result("cancelled", account.plan);

  if (account.leaveReason !== null && account.paidUntil !== null) {
    return todayKey <= account.paidUntil ? result("active", account.plan) : result("cancelled", account.plan);
  }

  if ((account.plan === "monthly" || account.plan === "yearly") && account.paidUntil !== null) {
    if (todayKey <= account.paidUntil) return result("active", account.plan);
    if (todayKey <= addDaysToDayKey(account.paidUntil, account.graceDays)) return result("unpaid", account.plan);
    return result("paused", account.plan);
  }

  if (todayKey <= account.trialEndsAt) return result("trial", account.plan);
  return result("paused", account.plan);
}

export function computeBillingStatus(account: AccountStatusInput, todayKey: string, hasOnetimePayment = false): BillingStatus {
  const status = computeStatus(account, todayKey, hasOnetimePayment).status;
  if (status === "unpaid") return "due";
  if (status === "paused") return "overdue";
  if (status === "cancelled") return "paused";
  return status;
}

function result(status: AccountStatus, plan: Plan): ComputedAccountStatus {
  const pageLive = status === "trial" || status === "active" || status === "unpaid";
  return { status, pageLive, serverFeaturesEnabled: pageLive && plan !== "onetime" };
}
