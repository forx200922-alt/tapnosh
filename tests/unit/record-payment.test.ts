import { describe, expect, it } from "vitest";
import { EditPaymentSchema, PaymentRuleError, recordPayment, type PaymentAccount } from "../../src/server/admin/accounts/payments";

const monthlyAccount: PaymentAccount = { plan: "monthly", status: "trial", paidUntil: null, packBasic: false, packPremium: false, packAdvanced: false };
const payment = (kind: string, paid_on: string, overrides: Record<string, unknown> = {}) => ({ kind, amount_rs: 600, paid_on, ...overrides });

describe("recordPayment", () => {
  it("calculates the first monthly coverage from paid_on", () => {
    const result = recordPayment(monthlyAccount, payment("first", "2026-01-10"));
    expect(result.payment).toMatchObject({ coversFrom: "2026-01-10", coversTo: "2026-02-10", planAtPayment: "monthly" });
    expect(result.account.paidUntil).toBe("2026-02-10");
  });

  it("starts renewal after paid_until when that date is later than paid_on", () => {
    const result = recordPayment({ ...monthlyAccount, paidUntil: "2026-01-31" }, payment("renewal", "2026-01-10"));
    expect(result.payment).toMatchObject({ coversFrom: "2026-02-01", coversTo: "2026-03-01" });
  });

  it("uses calendar overflow for month and year coverage", () => {
    expect(recordPayment({ ...monthlyAccount, paidUntil: "2026-01-15" }, payment("renewal", "2026-01-31")).payment.coversTo).toBe("2026-03-03");
    expect(recordPayment({ ...monthlyAccount, plan: "yearly" }, payment("first", "2028-02-29")).payment.coversTo).toBe("2029-03-01");
  });

  it("creates a pack ledger payment without mutating pack flags directly", () => {
    const result = recordPayment(monthlyAccount, payment("pack", "2026-01-10", { pack: "premium" }));
    expect(result.account.packPremium).toBe(false);
    expect(result.payment).toMatchObject({ packKey: "premium", kind: "pack", planAtPayment: "monthly" });
  });

  it("requires a note for a zero-value pack grant", () => {
    expect(() => recordPayment(monthlyAccount, payment("pack", "2026-01-10", { pack: "basic", amount_rs: 0 }))).toThrow();
    expect(recordPayment(monthlyAccount, payment("pack", "2026-01-10", { pack: "basic", amount_rs: 0, note: "Pilot" })).payment.amountRs).toBe(0);
  });

  it("stores complimentary coverage through the entered date", () => {
    const result = recordPayment(monthlyAccount, payment("complimentary", "2026-01-10", { amount_rs: 0, covers_to: "2026-02-15", note: "Free pilot" }));
    expect(result.payment).toMatchObject({ coversFrom: "2026-01-10", coversTo: "2026-02-15", amountRs: 0 });
  });

  it("does not allow one-time payments to change an account plan", () => {
    expect(() => recordPayment(monthlyAccount, payment("onetime", "2026-01-10"))).toThrow(PaymentRuleError);
    expect(recordPayment({ ...monthlyAccount, plan: "onetime" }, payment("onetime", "2026-01-10")).account.plan).toBe("onetime");
  });

  it("rejects malformed dates and undeclared fields", () => {
    expect(() => recordPayment(monthlyAccount, payment("first", "2026-02-30"))).toThrow();
    expect(() => recordPayment(monthlyAccount, payment("first", "2026-01-10", { kind_edit: "renewal" }))).toThrow();
  });

  it("rejects payment edits that try to change the kind", () => {
    expect(EditPaymentSchema.safeParse({ amount_rs: 600, kind: "renewal" }).success).toBe(false);
    expect(EditPaymentSchema.safeParse({ paid_on: "2026-01-10", note: "Corrected receipt" }).success).toBe(true);
  });
});
