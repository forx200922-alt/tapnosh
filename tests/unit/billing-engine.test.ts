import { describe, expect, it } from "vitest";
import { advancePaymentAllowed, createBillingPeriods, deriveBillingState, monthlyDueDate, type BillingPeriod } from "../../src/server/admin/accounts/billing-engine";

const settings = { graceDays: 7, autoBlock: true, mode: "anniversary" as const, fixedDays: 30 as const };
const account = { plan: "monthly" as const, handoverOn: "2026-12-01", trialEnabled: true, trialEndsAt: "2026-12-07", manualPaused: false };
const period = (start: string, end: string, voidedAt: number | null = null): BillingPeriod => ({ periodStart: start, periodEnd: end, amountRs: 600, voidedAt });

describe("card handover billing", () => {
  it("clamps a 31st handover to February and returns to the 31st in March", () => {
    expect(monthlyDueDate("2027-01-31", 1)).toBe("2027-02-28");
    expect(monthlyDueDate("2027-01-31", 2)).toBe("2027-03-31");
    expect(monthlyDueDate("2028-01-31", 1)).toBe("2028-02-29");
  });
  it("creates monthly rows on the handover anniversary and rejects overlap", () => {
    const rows = createBillingPeriods({ plan: "monthly", fromMonth: "2027-01", months: 3, mode: "anniversary", fixedDays: 30, existing: [], startDate: "2027-01-31", amountRs: 1800 });
    expect(rows).toEqual([
      { periodStart: "2027-01-31", periodEnd: "2027-02-27", amountRs: 600 },
      { periodStart: "2027-02-28", periodEnd: "2027-03-30", amountRs: 600 },
      { periodStart: "2027-03-31", periodEnd: "2027-04-29", amountRs: 600 },
    ]);
    expect(() => createBillingPeriods({ plan: "monthly", fromMonth: "2027-02", months: 1, mode: "anniversary", fixedDays: 30, existing: [period(rows[1]!.periodStart, rows[1]!.periodEnd)], startDate: "2027-01-31", amountRs: 600 })).toThrow(/overlap/);
  });
  it("allocates the total received across months without rounding it up", () => {
    const input = { plan: "monthly" as const, fromMonth: "2027-01", months: 2, mode: "calendar_month" as const, fixedDays: 30 as const, existing: [], startDate: "2027-01-01" };
    expect(createBillingPeriods({ ...input, amountRs: 1200 }).map((row) => row.amountRs)).toEqual([600, 600]);
    expect(createBillingPeriods({ ...input, amountRs: 1201 }).map((row) => row.amountRs)).toEqual([601, 600]);
  });
  it("keeps cancelled service active through the paid period", () => {
    const cancelled = { ...account, cancelsAtEnd: true };
    const paid = [period("2027-01-01", "2027-01-31")];
    expect(deriveBillingState(cancelled, paid, "2027-01-31", settings).status).toBe("active");
    expect(deriveBillingState(cancelled, paid, "2027-02-01", settings).status).toBe("blocked");
  });
  it("uses the chosen 9 January block boundary after December coverage", () => {
    const active = [period("2026-12-01", "2026-12-31")];
    expect(deriveBillingState(account, active, "2026-12-31", settings).status).toBe("active");
    expect(deriveBillingState(account, active, "2027-01-01", settings).status).toBe("grace");
    expect(deriveBillingState(account, active, "2027-01-08", settings).status).toBe("grace");
    expect(deriveBillingState(account, active, "2027-01-09", settings).status).toBe("blocked");
    expect(deriveBillingState(account, active, "2027-01-09", settings).blockedFrom).toBe("2027-01-09");
  });
  it("ignores voided payments and preserves one-time access", () => {
    expect(deriveBillingState(account, [period("2026-12-01", "2026-12-31", 1)], "2027-01-09", settings).status).toBe("blocked");
    expect(deriveBillingState({ ...account, plan: "onetime" }, [], "2030-01-01", settings, true).status).toBe("one_time");
  });
  it("uses handover as first due date without a trial and gives a trial only when enabled", () => {
    expect(deriveBillingState({ ...account, trialEnabled: false, handoverOn: "2027-01-01" }, [], "2027-01-02", settings).dueDate).toBe("2027-01-01");
    expect(deriveBillingState({ ...account, handoverOn: "2027-01-08", trialEndsAt: "2027-01-07" }, [], "2027-01-07", settings).status).toBe("trial");
    expect(deriveBillingState({ ...account, handoverOn: "2027-01-08", trialEndsAt: "2027-01-07" }, [], "2027-01-08", settings).status).toBe("grace");
  });
  it("creates calendar and fixed-day periods, including leap February", () => {
    expect(createBillingPeriods({ plan: "monthly", fromMonth: "2028-02", months: 1, mode: "calendar_month", fixedDays: 30, existing: [], startDate: "2028-01-01", amountRs: 600 })[0])
      .toMatchObject({ periodStart: "2028-02-01", periodEnd: "2028-02-29" });
    expect(createBillingPeriods({ plan: "monthly", fromMonth: "2028-02", months: 1, mode: "fixed_days", fixedDays: 30, existing: [], startDate: "2028-02-01", amountRs: 600 })[0])
      .toMatchObject({ periodStart: "2028-02-01", periodEnd: "2028-03-01" });
  });
  it("creates twelve calendar months for a yearly account", () => {
    expect(createBillingPeriods({ plan: "yearly", fromMonth: "2028-02", months: 1, mode: "anniversary", fixedDays: 30, existing: [], startDate: "2028-02-29", amountRs: 7200 })[0])
      .toMatchObject({ periodStart: "2028-02-29", periodEnd: "2029-02-27" });
  });
  it("honours the advance-payment setting without changing the next due month", () => {
    expect(advancePaymentAllowed("2027-02", 1, "2027-02-28", false)).toBe(true);
    expect(advancePaymentAllowed("2027-03", 1, "2027-02-28", false)).toBe(false);
    expect(advancePaymentAllowed("2027-02", 2, "2027-02-28", false)).toBe(false);
    expect(advancePaymentAllowed("2027-03", 2, "2027-02-28", true)).toBe(true);
  });
});
