import { z } from "zod";
import { createUlid } from "../../../shared/ids";
import { addDaysToDayKey, dayNumber } from "../../../shared/time";
import { recordPayment, type PaymentAccount, type RecordedPayment } from "./payments";
import { recomputeAccount } from "./recompute";

const packGrantSchema = z.strictObject({
  pack: z.enum(["basic", "premium", "advanced"]),
  amount_rs: z.number().int().nonnegative(),
  paid_on: z.string(),
  note: z.string().trim().max(500).optional(),
}).superRefine((pack, context) => {
  if (pack.amount_rs === 0 && !pack.note) context.addIssue({ code: "custom", path: ["note"], message: "Zero-value pack grants require a note" });
});

export const CreateAccountSchema = z.strictObject({
  business_name: z.string().trim().min(1).max(100),
  owner_name: z.string().trim().min(1).max(100),
  owner_phone: z.string().trim().min(1).max(30),
  plan: z.enum(["monthly", "yearly", "onetime"]),
  packs: z.array(packGrantSchema).max(3),
  notes: z.string().trim().max(2000).optional(),
  trial_days: z.number().int().min(0).max(90).optional(),
  first_payment: z.strictObject({
    kind: z.enum(["first", "onetime"]),
    amount_rs: z.number().int().positive(),
    paid_on: z.string(),
  }).optional(),
});

export type CreateAccountInput = z.infer<typeof CreateAccountSchema>;

export type NewAccount = {
  id: string;
  businessName: string;
  ownerName: string;
  ownerPhone: string;
  plan: PaymentAccount["plan"];
  status: PaymentAccount["status"];
  trialEndsAt: string;
  startedAt: number;
  paidUntil: string | null;
  graceDays: number;
  packBasic: boolean;
  packPremium: boolean;
  packAdvanced: boolean;
  notes: string | null;
  createdAt: number;
};

export type CreatedAccountDraft = { account: NewAccount; payments: RecordedPayment[] };

export function createAccountDraft(rawInput: unknown, todayKey: string, now = Date.now()): CreatedAccountDraft {
  const input = CreateAccountSchema.parse(rawInput);
  dayNumber(todayKey);
  if (input.first_payment !== undefined) {
    if ((input.plan === "onetime") !== (input.first_payment.kind === "onetime")) throw new Error("First payment kind must match the account plan");
    dayNumber(input.first_payment.paid_on);
  }
  for (const pack of input.packs) dayNumber(pack.paid_on);

  const trialEndsAt = addDaysToDayKey(todayKey, input.trial_days ?? 7);
  const account: NewAccount = {
    id: createUlid(now), businessName: input.business_name, ownerName: input.owner_name, ownerPhone: input.owner_phone,
    plan: input.plan, status: "trial", trialEndsAt, startedAt: now, paidUntil: null, graceDays: 7,
    packBasic: false, packPremium: false, packAdvanced: false, notes: input.notes ?? null, createdAt: now,
  };

  let working: PaymentAccount = account;
  const payments: RecordedPayment[] = [];
  if (input.first_payment !== undefined) {
    const first = recordPayment(working, { kind: input.first_payment.kind, amount_rs: input.first_payment.amount_rs, paid_on: input.first_payment.paid_on });
    working = first.account;
    payments.push(first.payment);
  }
  for (const pack of input.packs) {
    const granted = recordPayment(working, { kind: "pack", ...pack });
    payments.push(granted.payment);
  }

  const ledger = payments.map((payment, index) => ({
    id: `${account.id}-${index}`, kind: payment.kind, packKey: payment.packKey,
    planAtPayment: payment.planAtPayment, paidOn: payment.paidOn, coversTo: payment.coversTo,
    createdAt: now + index, voidedAt: null,
  }));
  const computed = recomputeAccount({
    plan: working.plan, status: working.status, trialEndsAt, paidUntil: working.paidUntil,
    graceDays: account.graceDays, leaveReason: null,
  }, ledger, todayKey);
  return {
    account: { ...account, ...working, status: computed.status, paidUntil: computed.paidUntil,
      packBasic: computed.packBasic, packPremium: computed.packPremium, packAdvanced: computed.packAdvanced },
    payments,
  };
}

export function generateTemporaryPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  let password = "";
  const maxAccepted = Math.floor(256 / alphabet.length) * alphabet.length;
  for (const byte of bytes) {
    if (byte >= maxAccepted) continue;
    password += alphabet[byte % alphabet.length];
    if (password.length === 16) return password;
  }
  return password + generateTemporaryPassword();
}

export function generateUsername(businessName: string, suffix: string): string {
  const base = businessName.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/gu, "")
    .replace(/[^a-z0-9]+/gu, "").slice(0, 20) || "restaurant";
  return `${base}${suffix}`;
}
