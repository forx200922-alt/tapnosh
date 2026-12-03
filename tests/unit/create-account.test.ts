import { describe, expect, it } from "vitest";
import { createAccountDraft, generateTemporaryPassword, generateUsername } from "../../src/server/admin/accounts/create";

const input = { business_name: "Cafe Noor", owner_name: "Amina Noor", owner_phone: "+923001234567", plan: "monthly", packs: [] };

describe("createAccountDraft", () => {
  it("starts an unpaid account in trial", () => {
    const result = createAccountDraft(input, "2026-01-10", 1_800_000_000_000);
    expect(result.account).toMatchObject({ status: "trial", trialEndsAt: "2026-01-17", paidUntil: null });
    expect(result.payments).toEqual([]);
  });

  it("records an initial subscription payment in the account draft", () => {
    const result = createAccountDraft({ ...input, first_payment: { kind: "first", amount_rs: 600, paid_on: "2026-01-10" } }, "2026-01-10", 1_800_000_000_000);
    expect(result.account).toMatchObject({ status: "active", paidUntil: "2026-02-10" });
    expect(result.payments[0]).toMatchObject({ kind: "first", coversFrom: "2026-01-10", coversTo: "2026-02-10" });
  });

  it("creates initial pack payment rows and computes pack flags from them", () => {
    const result = createAccountDraft({ ...input, packs: [{ pack: "basic", amount_rs: 250, paid_on: "2026-01-10" }] }, "2026-01-10");
    expect(result.account.packBasic).toBe(true);
    expect(result.payments).toHaveLength(1);
    expect(result.payments[0]).toMatchObject({ kind: "pack", packKey: "basic", amountRs: 250 });
  });

  it("allows a zero-value pack grant only with a note", () => {
    expect(() => createAccountDraft({ ...input, packs: [{ pack: "basic", amount_rs: 0, paid_on: "2026-01-10" }] }, "2026-01-10")).toThrow();
    expect(createAccountDraft({ ...input, packs: [{ pack: "basic", amount_rs: 0, paid_on: "2026-01-10", note: "Pilot" }] }, "2026-01-10").account.packBasic).toBe(true);
  });

  it("supports a custom trial length and rejects a mismatched initial payment kind", () => {
    expect(createAccountDraft({ ...input, trial_days: 14 }, "2026-01-10").account.trialEndsAt).toBe("2026-01-24");
    expect(() => createAccountDraft({ ...input, first_payment: { kind: "onetime", amount_rs: 6000, paid_on: "2026-01-10" } }, "2026-01-10")).toThrow();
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
