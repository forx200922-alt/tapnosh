import { addCalendarMonthsWithOverflow, addDaysToDayKey } from "../../../shared/time";
import { computeStatus, type AccountStatusInput } from "./status";

export type LedgerPayment = {
  id: string;
  kind: "first" | "renewal" | "pack" | "onetime" | "change_fee" | "complimentary";
  packKey: "basic" | "premium" | "advanced" | null;
  planAtPayment: "monthly" | "yearly" | "onetime";
  paidOn: string;
  coversTo: string | null;
  createdAt: number;
  voidedAt: number | null;
};

export type RecomputedAccount = {
  status: AccountStatusInput["status"];
  paidUntil: string | null;
  packBasic: boolean;
  packPremium: boolean;
  packAdvanced: boolean;
  hasOnetimePayment: boolean;
  coverageByPayment: Map<string, { coversFrom: string | null; coversTo: string | null }>;
};

export function recomputeAccount(account: AccountStatusInput, payments: readonly LedgerPayment[], todayKey: string): RecomputedAccount {
  const active = payments.filter((payment) => payment.voidedAt === null)
    .sort((first, second) => first.paidOn.localeCompare(second.paidOn) || first.createdAt - second.createdAt || first.id.localeCompare(second.id));
  let paidUntil: string | null = null;
  let packBasic = false; let packPremium = false; let packAdvanced = false;
  const coverageByPayment = new Map<string, { coversFrom: string | null; coversTo: string | null }>();

  for (const payment of active) {
    if (payment.kind === "pack") {
      if (payment.packKey === "basic") packBasic = true;
      if (payment.packKey === "premium") packPremium = true;
      if (payment.packKey === "advanced") packAdvanced = true;
      coverageByPayment.set(payment.id, { coversFrom: null, coversTo: null });
      continue;
    }
    if (payment.kind === "first" || payment.kind === "renewal" || payment.kind === "complimentary") {
      const nextDay: string = paidUntil === null ? payment.paidOn : addDaysToDayKey(paidUntil, 1);
      const coversFrom: string = payment.paidOn > nextDay ? payment.paidOn : nextDay;
      const coversTo: string | null = payment.kind === "complimentary"
        ? payment.coversTo
        : addCalendarMonthsWithOverflow(coversFrom, payment.planAtPayment === "monthly" ? 1 : 12);
      if (coversTo === null || coversTo < coversFrom) throw new RangeError("Payment coverage end must be on or after its start");
      coverageByPayment.set(payment.id, { coversFrom, coversTo });
      paidUntil = coversTo;
      continue;
    }
    coverageByPayment.set(payment.id, { coversFrom: null, coversTo: null });
  }

  const hasOnetimePayment = account.plan === "onetime" && active.some((payment) => payment.kind === "onetime");
  const computed = computeStatus({ ...account, paidUntil }, todayKey, hasOnetimePayment);
  return { status: computed.status, paidUntil, packBasic, packPremium, packAdvanced, hasOnetimePayment, coverageByPayment };
}
