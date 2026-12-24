import { describe, expect, it } from "vitest";
import { createAccountDraft, generateTemporaryPassword, generateUsername } from "../../src/server/admin/accounts/create";

const input = { business_name: "Cafe Noor", owner_name: "Amina Noor", owner_phone: "+923001234567", plan: "monthly", packs: [] };

describe("createAccountDraft", () => {
  it("starts without a trial and makes handover the first due date", () => {
    const result = createAccountDraft(input, "2026-01-10", 1_800_000_000_000);
    expect(result.account).toMatchObject({ status: "unpaid", handoverOn: "2026-01-10", trialEnabled: false, paidUntil: null });
    expect(result.payments).toEqual([]);
  });

  it("moves handover and the first payment seven days when trial is enabled", () => {
    const result = createAccountDraft({ ...input, trial_enabled: true }, "2026-01-10");
    expect(result.account).toMatchObject({ status: "trial", handoverOn: "2026-01-17", trialEndsAt: "2026-01-16", trialEnabled: true, paidUntil: "2026-01-16" });
  });

  it("keeps the selected handover day and planned card count", () => {
    const result = createAccountDraft({ ...input, handover_on: "2026-01-31", cards_count: 4 }, "2026-01-10");
    expect(result.account).toMatchObject({ handoverOn: "2026-01-31", cardsPlanned: 4, pricePerCardSnapshot: 600 });
  });

  it("requires first subscription payment through Mark as Paid", () => {
    expect(() => createAccountDraft({ ...input, first_payment: { kind: "first", amount_rs: 600, paid_on: "2026-01-10" } }, "2026-01-10")).toThrow();
  });

  it("creates initial pack payment rows and computes pack flags from them", () => {
    const result = createAccountDraft({ ...input, packs: [{ pack: "basic", amount_rs: 250, paid_on: "2026-01-10" }] }, "2026-01-10");
    expect(result.account.packBasic).toBe(true);
    expect(result.payments).toHaveLength(1);
    expect(result.payments[0]).toMatchObject({ kind: "pack", packKey: "basic", amountRs: 250 });
  });

  it("stores all-features and separately priced add-ons in the account draft", () => {
    const result = createAccountDraft({ ...input, all_features: true }, "2026-01-10");
    expect(result.account.allFeatures).toBe(true);
    expect(result.addons).toEqual([]);
    const addon = createAccountDraft({ ...input, addons: [{ feature_key: "wifi", price_paid: 150 }] }, "2026-01-10");
    expect(addon.addons).toEqual([{ featureKey: "wifi", pricePaid: 150 }]);
  });

  it("rejects an add-on already included in a selected pack", () => {
    expect(() => createAccountDraft({ ...input, packs: [{ pack: "basic", amount_rs: 300, paid_on: "2026-01-10" }], addons: [{ feature_key: "wifi", price_paid: 150 }] }, "2026-01-10")).toThrow();
  });

  it("allows a zero-value pack grant only with a note", () => {
    expect(() => createAccountDraft({ ...input, packs: [{ pack: "basic", amount_rs: 0, paid_on: "2026-01-10" }] }, "2026-01-10")).toThrow();
    expect(createAccountDraft({ ...input, packs: [{ pack: "basic", amount_rs: 0, paid_on: "2026-01-10", note: "Pilot" }] }, "2026-01-10").account.packBasic).toBe(true);
  });

  it("supports a custom trial length", () => {
    expect(createAccountDraft({ ...input, trial_enabled: true, trial_days: 14 }, "2026-01-10").account.handoverOn).toBe("2026-01-24");
  });
});

describe("owner credentials", () => {
  it("creates normalized usernames and long temporary passwords", () => {
    expect(generateUsername("Café Noor!", "8472")).toBe("cafenoor8472");
    const password = generateTemporaryPassword();
    expect(password).toHaveLength(16);
    expect(password).toMatch(/^[A-Za-z2-9!@#$%]+$/u);
  });
});
