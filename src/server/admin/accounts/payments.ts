import { z } from "zod";
import { addCalendarMonthsWithOverflow, addDaysToDayKey, dayNumber } from "../../../shared/time";
import type { AccountStatus, Plan } from "./status";

const dayKeySchema = z.string().refine((value) => {
  try { dayNumber(value); return true; } catch { return false; }
}, "Expected a valid YYYY-MM-DD date");

export const RecordPaymentSchema = z.strictObject({
  kind: z.enum(["first", "renewal", "pack", "onetime", "change_fee", "complimentary"]),
  pack: z.enum(["basic", "premium", "advanced"]).optional(),
  amount_rs: z.number().int().nonnegative(),
  paid_on: dayKeySchema,
  covers_to: dayKeySchema.optional(),
  note: z.string().trim().max(500).optional(),
}).superRefine((input, context) => {
  if (input.kind === "pack") {
    if (input.pack === undefined) context.addIssue({ code: "custom", path: ["pack"], message: "Pack payment must identify a pack" });
    if (input.amount_rs === 0 && !input.note) context.addIssue({ code: "custom", path: ["note"], message: "Zero-value pack payments require a note" });
  } else {
    if (input.pack !== undefined) context.addIssue({ code: "custom", path: ["pack"], message: "Only pack payments accept a pack" });
    if (input.kind === "complimentary") {
      if (input.amount_rs !== 0) context.addIssue({ code: "custom", path: ["amount_rs"], message: "Complimentary payments must be zero" });
      if (input.covers_to === undefined) context.addIssue({ code: "custom", path: ["covers_to"], message: "Complimentary payments require a coverage end date" });
      if (!input.note) context.addIssue({ code: "custom", path: ["note"], message: "Complimentary payments require a note" });
    } else {
      if (input.amount_rs === 0) context.addIssue({ code: "custom", path: ["amount_rs"], message: "Payment amount must be positive" });
      if (input.covers_to !== undefined) context.addIssue({ code: "custom", path: ["covers_to"], message: "Only complimentary payments accept a coverage end date" });
    }
  }
});

export type RecordPaymentInput = z.infer<typeof RecordPaymentSchema>;

export const EditPaymentSchema = z.strictObject({
  amount_rs: z.number().int().nonnegative().optional(),
  paid_on: dayKeySchema.optional(),
  note: z.string().trim().max(500).nullable().optional(),
}).refine((input) => Object.keys(input).length > 0, "At least one editable field is required");

export type PaymentAccount = {
  plan: Plan;
  status: AccountStatus;
  paidUntil: string | null;
  packBasic: boolean;
  packPremium: boolean;
  packAdvanced: boolean;
};

export type RecordedPayment = {
  kind: RecordPaymentInput["kind"];
  packKey: "basic" | "premium" | "advanced" | null;
  planAtPayment: Plan;
  amountRs: number;
  paidOn: string;
  coversFrom: string | null;
  coversTo: string | null;
  note: string | null;
};

export type RecordPaymentResult = { account: PaymentAccount; payment: RecordedPayment };

export class PaymentRuleError extends Error {
  constructor(readonly code: "plan_mismatch", message: string) { super(message); }
}

export function recordPayment(account: PaymentAccount, rawInput: unknown): RecordPaymentResult {
  const input = RecordPaymentSchema.parse(rawInput);
  if ((input.kind === "pack") !== (input.pack !== undefined)) {
    throw new Error("A pack payment must identify exactly one pack");
  }
  if ((input.kind === "first" || input.kind === "renewal") && account.plan === "onetime") {
    throw new PaymentRuleError("plan_mismatch", "Subscription payments are not available on the one-time plan");
  }
  if (input.kind === "onetime" && account.plan !== "onetime") {
    throw new PaymentRuleError("plan_mismatch", "One-time payments require the one-time plan");
  }
  if (input.kind === "complimentary" && account.plan === "onetime") {
    throw new PaymentRuleError("plan_mismatch", "Complimentary periods require a monthly or yearly plan");
  }

  let coversFrom: string | null = null;
  let coversTo: string | null = input.kind === "complimentary" ? input.covers_to ?? null : null;
  let nextAccount = { ...account };
  if (input.kind === "first" || input.kind === "renewal") {
    const nextAvailableDay = account.paidUntil === null ? input.paid_on : addDaysToDayKey(account.paidUntil, 1);
    coversFrom = input.paid_on > nextAvailableDay ? input.paid_on : nextAvailableDay;
    coversTo = addCalendarMonthsWithOverflow(coversFrom, account.plan === "monthly" ? 1 : 12);
  } else if (input.kind === "complimentary") {
    coversFrom = input.paid_on;
  }

  if (input.kind === "first" || input.kind === "renewal" || input.kind === "complimentary") {
    nextAccount = { ...nextAccount, paidUntil: coversTo };
  }

  return {
    account: nextAccount,
    payment: {
      kind: input.kind,
      packKey: input.pack ?? null,
      planAtPayment: account.plan,
      amountRs: input.amount_rs,
      paidOn: input.paid_on,
      coversFrom,
      coversTo,
      note: input.note ?? null,
    },
  };
}
