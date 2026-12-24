import { drizzle } from "drizzle-orm/d1";
import { accounts, phaseOneSchema } from "../../lib/schema";
import { accountBillingSnapshot } from "./billing-repository";

export async function refreshAccountStatuses(database: D1Database, todayKey: string): Promise<void> {
  const db = drizzle(database, { schema: phaseOneSchema });
  const accountRows = await db.select().from(accounts).all();
  const updates: D1PreparedStatement[] = [];
  for (const account of accountRows) {
    const computed = await accountBillingSnapshot(database, account, todayKey);
    const status = computed.status === "active" || computed.status === "one_time" ? "active"
      : computed.status === "trial" ? "trial" : computed.status === "grace" ? "unpaid" : "paused";
    if (status !== account.status || computed.paidUntil !== account.paidUntil) {
      updates.push(database.prepare("UPDATE accounts SET status = ?, paid_until = ? WHERE id = ?").bind(status, computed.paidUntil, account.id));
    }
  }

  for (let offset = 0; offset < updates.length; offset += 100) {
    const group = updates.slice(offset, offset + 100);
    const [first, ...rest] = group;
    if (first !== undefined) await database.batch([first, ...rest]);
  }
}
