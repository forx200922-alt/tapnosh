import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { accounts, payments, phaseOneSchema } from "../../lib/schema";
import { computeStatus } from "./status";

export async function refreshAccountStatuses(database: D1Database, todayKey: string): Promise<void> {
  const db = drizzle(database, { schema: phaseOneSchema });
  const accountRows = await db.select().from(accounts).all();
  const onetimePayments = await db.select({ accountId: payments.accountId })
    .from(payments)
    .where(and(eq(payments.kind, "onetime"), isNull(payments.voidedAt)))
    .groupBy(payments.accountId)
    .all();
  const paidOnetimeAccountIds = new Set(onetimePayments.map((payment) => payment.accountId));

  const updates = accountRows.flatMap((account): D1PreparedStatement[] => {
    const computed = computeStatus({
      plan: account.plan,
      status: account.status,
      trialEndsAt: account.trialEndsAt,
      paidUntil: account.paidUntil,
      graceDays: account.graceDays,
      leaveReason: account.leaveReason,
    }, todayKey, paidOnetimeAccountIds.has(account.id));
    return computed.status === account.status
      ? []
      : [database.prepare("UPDATE accounts SET status = ? WHERE id = ?").bind(computed.status, account.id)];
  });

  for (let offset = 0; offset < updates.length; offset += 100) {
    const group = updates.slice(offset, offset + 100);
    const [first, ...rest] = group;
    if (first !== undefined) await database.batch([first, ...rest]);
  }
}
