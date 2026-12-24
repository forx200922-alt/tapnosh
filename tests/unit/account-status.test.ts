import { describe, expect, it } from "vitest";
import { computeBillingStatus, computeStatus, type AccountStatusInput } from "../../src/server/admin/accounts/status";

const baseAccount: AccountStatusInput = {
  plan: "monthly",
  status: "trial",
  trialEndsAt: "2026-01-08",
  paidUntil: null,
  graceDays: 7,
  leaveReason: null,
};

describe("computeStatus", () => {
  it("keeps cancelled accounts cancelled", () => {
    expect(computeStatus({ ...baseAccount, status: "cancelled" }, "2026-01-01")).toEqual({
      status: "cancelled", pageLive: false, serverFeaturesEnabled: false,
    });
  });

  it("keeps a scheduled cancellation active through the paid date", () => {
    expect(computeStatus({ ...baseAccount, paidUntil: "2026-01-31", leaveReason: "closing" }, "2026-01-31")).toEqual({
      status: "active", pageLive: true, serverFeaturesEnabled: true,
    });
  });

  it("cancels at the end of a scheduled paid period", () => {
    expect(computeStatus({ ...baseAccount, paidUntil: "2026-01-31", leaveReason: "closing" }, "2026-02-01").status).toBe("cancelled");
  });

  it("marks a paid monthly plan active through paid_until", () => {
    expect(computeStatus({ ...baseAccount, paidUntil: "2026-01-31" }, "2026-01-31").status).toBe("active");
  });

  it("keeps a complimentary paid period active through covers_to", () => {
    expect(computeStatus({ ...baseAccount, paidUntil: "2026-01-20" }, "2026-01-20")).toEqual({
      status: "active", pageLive: true, serverFeaturesEnabled: true,
    });
  });

  it("moves an ended complimentary paid period to unpaid during grace", () => {
    expect(computeStatus({ ...baseAccount, paidUntil: "2026-01-20" }, "2026-01-21")).toEqual({
      status: "unpaid", pageLive: true, serverFeaturesEnabled: true,
    });
  });

  it("marks a paid yearly plan active through paid_until", () => {
    expect(computeStatus({ ...baseAccount, plan: "yearly", paidUntil: "2026-12-31" }, "2026-12-31").status).toBe("active");
  });

  it("marks a plan unpaid during the inclusive grace period", () => {
    expect(computeStatus({ ...baseAccount, paidUntil: "2026-01-31" }, "2026-02-07")).toEqual({
      status: "unpaid", pageLive: true, serverFeaturesEnabled: true,
    });
  });

  it("pauses after the grace period", () => {
    expect(computeStatus({ ...baseAccount, paidUntil: "2026-01-31" }, "2026-02-08")).toEqual({
      status: "paused", pageLive: false, serverFeaturesEnabled: false,
    });
  });

  it("keeps a no-payment account in trial through its end date", () => {
    expect(computeStatus(baseAccount, "2026-01-08")).toEqual({
      status: "trial", pageLive: true, serverFeaturesEnabled: true,
    });
  });

  it("pauses a trial account after trial_ends_at", () => {
    expect(computeStatus(baseAccount, "2026-01-09").status).toBe("paused");
  });

  it("keeps a one-time account active only after its one-time payment", () => {
    expect(computeStatus({ ...baseAccount, plan: "onetime" }, "2026-01-09")).toEqual({
      status: "paused", pageLive: false, serverFeaturesEnabled: false,
    });
    expect(computeStatus({ ...baseAccount, plan: "onetime" }, "2026-01-09", true)).toEqual({
      status: "active", pageLive: true, serverFeaturesEnabled: false,
    });
  });

  it("rejects malformed grace dates instead of calculating a wrong status", () => {
    expect(() => computeStatus({ ...baseAccount, paidUntil: "not-a-date" }, "2026-02-01")).toThrow();
  });
});

describe("computeBillingStatus", () => {
  it("reports due during grace and overdue after grace", () => {
    expect(computeBillingStatus({ ...baseAccount, paidUntil: "2026-01-31" }, "2026-02-07")).toBe("due");
    expect(computeBillingStatus({ ...baseAccount, paidUntil: "2026-01-31" }, "2026-02-08")).toBe("overdue");
  });

  it("reports expired trials as overdue and cancellation as paused", () => {
    expect(computeBillingStatus(baseAccount, "2026-01-09")).toBe("overdue");
    expect(computeBillingStatus({ ...baseAccount, status: "cancelled" }, "2026-01-01")).toBe("paused");
  });
});
