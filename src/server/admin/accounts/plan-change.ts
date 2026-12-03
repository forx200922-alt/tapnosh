import type { Plan } from "./status";

export type PlanChangeAudit = {
  id: string;
  actorId: string;
  action: "account.change_plan";
  entity: string;
  details: { old_plan: Plan; new_plan: Plan; payment_recorded: boolean };
  createdAt: number;
};

export function makePlanChangeAudit(input: {
  id: string;
  actorId: string;
  accountId: string;
  oldPlan: Plan;
  newPlan: Plan;
  paymentRecorded: boolean;
  createdAt: number;
}): PlanChangeAudit {
  return {
    id: input.id,
    actorId: input.actorId,
    action: "account.change_plan",
    entity: input.accountId,
    details: { old_plan: input.oldPlan, new_plan: input.newPlan, payment_recorded: input.paymentRecorded },
    createdAt: input.createdAt,
  };
}
