import { describe, expect, it } from "vitest";
import { recomputeAccount, type LedgerPayment } from "../../src/server/admin/accounts/recompute";
import type { AccountStatusInput } from "../../src/server/admin/accounts/status";

const account: AccountStatusInput = { plan: "monthly", status: "trial", trialEndsAt: "2026-01-08", paidUntil: null, graceDays: 7, leaveReason: null };
const row = (id: string, kind: LedgerPayment["kind"], paidOn: string, overrides: Partial<LedgerPayment> = {}): LedgerPayment => ({
  id, kind, packKey: null, planAtPayment: "monthly", paidOn, coversTo: null, createdAt: Number(id), voidedAt: null, ...overrides,
});

describe("recomputeAccount", () => {
  it("rebuilds later coverage after a middle renewal is voided", () => {
    const payments = [
      row("1", "first", "2026-01-01"),
      row("2", "renewal", "2026-02-01"),
      row("3", "renewal", "2026-03-01"),
    ];
    const withMiddle = recomputeAccount(account, payments, "2026-03-10");
    expect(withMiddle.coverageByPayment.get("3")).toEqual({ coversFrom: "2026-03-03", coversTo: "2026-04-03" });

    payments[1]!.voidedAt = 123;
    const withoutMiddle = recomputeAccount(account, payments, "2026-03-10");
    expect(withoutMiddle.coverageByPayment.has("2")).toBe(false);
    expect(withoutMiddle.coverageByPayment.get("3")).toEqual({ coversFrom: "2026-03-01", coversTo: "2026-04-01" });
    expect(withoutMiddle.paidUntil).toBe("2026-04-01");
  });

  it("turns off a pack flag when its only grant payment is voided", () => {
    const pack = row("1", "pack", "2026-01-01", { packKey: "premium" });
    expect(recomputeAccount(account, [pack], "2026-01-02").packPremium).toBe(true);
    pack.voidedAt = 123;
    expect(recomputeAccount(account, [pack], "2026-01-02").packPremium).toBe(false);
  });

  it("preserves an initial pack grant when an unrelated payment is voided", () => {
    const payments = [
      row("1", "pack", "2026-01-01", { packKey: "basic" }),
      row("2", "change_fee", "2026-01-02", { voidedAt: 456 }),
    ];
    expect(recomputeAccount(account, payments, "2026-01-03").packBasic).toBe(true);
  });

  it("makes an expired complimentary period unpaid during grace", () => {
    const result = recomputeAccount(account, [row("1", "complimentary", "2026-01-01", { coversTo: "2026-01-20" })], "2026-01-21");
    expect(result).toMatchObject({ status: "unpaid", paidUntil: "2026-01-20" });
  });

  it("falls back to trial or pause when the only one-time payment is voided", () => {
    const onetime = { ...account, plan: "onetime" as const };
    const payment = row("1", "onetime", "2026-01-02", { planAtPayment: "onetime" });
    expect(recomputeAccount(onetime, [payment], "2026-01-03")).toMatchObject({ status: "active", hasOnetimePayment: true });
    payment.voidedAt = 123;
    expect(recomputeAccount(onetime, [payment], "2026-01-03")).toMatchObject({ status: "trial", hasOnetimePayment: false });
    expect(recomputeAccount(onetime, [payment], "2026-01-09").status).toBe("paused");
  });
});
