import { describe, expect, it } from "vitest";
import { makePlanChangeAudit } from "../../src/server/admin/accounts/plan-change";

describe("changePlan audit", () => {
  it("creates an audit entry with the previous and new plans", () => {
    expect(makePlanChangeAudit({
      id: "audit-1", actorId: "admin-1", accountId: "account-1", oldPlan: "monthly", newPlan: "onetime",
      paymentRecorded: true, createdAt: 123,
    })).toEqual({
      id: "audit-1", actorId: "admin-1", action: "account.change_plan", entity: "account-1",
      details: { old_plan: "monthly", new_plan: "onetime", payment_recorded: true }, createdAt: 123,
    });
  });
});
