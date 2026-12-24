import { z } from "zod";
import { createUlid } from "../../../shared/ids";
import { addDaysToDayKey, dayNumber } from "../../../shared/time";
import { recordPayment, type PaymentAccount, type RecordedPayment } from "./payments";
import { recomputeAccount } from "./recompute";
import { FeatureKeySchema } from "../../../shared/entitlements";
import { BILLING_DEFAULT_TRIAL_DAYS } from "../../../shared/constants";
import { pricing } from "../../../config/pricing";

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
  all_features: z.boolean().default(false),
  addons: z.array(z.strictObject({ feature_key: FeatureKeySchema, price_paid: z.number().int().positive() })).max(15).default([]),
  notes: z.string().trim().max(2000).optional(),
  trial_days: z.number().int().min(0).max(90).optional(),
  trial_enabled: z.boolean().default(false),
  handover_on: z.string().refine((value) => { try { dayNumber(value); return true; } catch { return false; } }).optional(),
  cards_count: z.number().int().min(1).max(9999).default(1),
}).superRefine((value, context) => {
  const packNames = new Set(value.packs.map((item) => item.pack));
  const included = new Set<z.infer<typeof FeatureKeySchema>>();
  if (packNames.has("basic")) ["wifi", "pic_menu", "feedback"].forEach((feature) => included.add(FeatureKeySchema.parse(feature)));
  if (packNames.has("premium")) ["menu", "find_your_taste", "deals", "testimonials", "split_bill", "payment_details", "games", "kids_corner"].forEach((feature) => included.add(FeatureKeySchema.parse(feature)));
  if (packNames.has("advanced")) ["daily_spin", "daily_challenge", "table_trivia", "games", "kids_corner"].forEach((feature) => included.add(FeatureKeySchema.parse(feature)));
  if (value.all_features && value.addons.length > 0) context.addIssue({ code: "custom", path: ["addons"], message: "All features already includes every add-on" });
  const seen = new Set<string>();
  value.addons.forEach((addon, index) => {
    if (seen.has(addon.feature_key)) context.addIssue({ code: "custom", path: ["addons", index, "feature_key"], message: "Duplicate add-on" });
    if (included.has(addon.feature_key)) context.addIssue({ code: "custom", path: ["addons", index, "feature_key"], message: "Feature is already included by a pack" });
    seen.add(addon.feature_key);
  });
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
  handoverOn: string;
  trialEnabled: boolean;
  cardsPlanned: number;
  pricePerCardSnapshot: number;
  startedAt: number;
  paidUntil: string | null;
  graceDays: number;
  packBasic: boolean;
  packPremium: boolean;
  packAdvanced: boolean;
  allFeatures: boolean;
  notes: string | null;
  createdAt: number;
};

export type CreatedAccountDraft = { account: NewAccount; payments: RecordedPayment[]; addons: Array<{ featureKey: string; pricePaid: number }> };

export function createAccountDraft(rawInput: unknown, todayKey: string, now = Date.now()): CreatedAccountDraft {
  const input = CreateAccountSchema.parse(rawInput);
  dayNumber(todayKey);
  for (const pack of input.packs) dayNumber(pack.paid_on);

  const handoverOn = input.handover_on ?? addDaysToDayKey(todayKey, input.trial_enabled ? (input.trial_days ?? BILLING_DEFAULT_TRIAL_DAYS) : 0);
  const trialEndsAt = input.trial_enabled ? addDaysToDayKey(handoverOn, -1) : addDaysToDayKey(todayKey, -1);
  const account: NewAccount = {
    id: createUlid(now), businessName: input.business_name, ownerName: input.owner_name, ownerPhone: input.owner_phone,
    plan: input.plan, status: input.trial_enabled && todayKey <= trialEndsAt ? "trial" : "unpaid", trialEndsAt, handoverOn, trialEnabled: input.trial_enabled, cardsPlanned: input.cards_count, pricePerCardSnapshot: pricing.base.monthlyPerCard, startedAt: now, paidUntil: null, graceDays: 7,
    packBasic: false, packPremium: false, packAdvanced: false, allFeatures: input.all_features, notes: input.notes ?? null, createdAt: now,
  };

  const working: PaymentAccount = account;
  const payments: RecordedPayment[] = [];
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
    account: { ...account, ...working, status: input.trial_enabled ? computed.status : "unpaid", paidUntil: input.trial_enabled ? trialEndsAt : computed.paidUntil,
      packBasic: computed.packBasic, packPremium: computed.packPremium, packAdvanced: computed.packAdvanced },
    payments,
    addons: input.addons.map(({ feature_key, price_paid }) => ({ featureKey: feature_key, pricePaid: price_paid })),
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
