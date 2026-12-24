import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

function apply(sql: DatabaseSync, name: string): void {
  const source = readFileSync(resolve(process.cwd(), "migrations", name), "utf8");
  for (const statement of source.split("--> statement-breakpoint")) if (statement.trim()) sql.exec(statement.trim());
}

describe("anniversary billing migration", () => {
  it("preserves legacy coverage and rejects a concurrent overlapping period", () => {
    const sql = new DatabaseSync(":memory:");
    try {
      for (const migration of readdirSync(resolve(process.cwd(), "migrations")).filter((name) => name.endsWith(".sql") && name < "0017-billing-anniversary.sql").sort()) apply(sql, migration);
      sql.prepare("INSERT INTO accounts(id,business_name,owner_name,owner_phone,plan,status,trial_ends_at,started_at,paid_until,grace_days,created_at) VALUES ('a','Cafe','Owner','0300','monthly','active','2026-12-08',1796083200000,'2027-01-31',7,1796083200000)").run();
      sql.prepare("INSERT INTO payments(id,account_id,kind,pack_key,plan_at_payment,amount_rs,paid_on,covers_from,covers_to,note,voided_at,void_reason,created_at,updated_at) VALUES ('p','a','renewal',NULL,'monthly',600,'2026-12-01','2026-12-01','2027-01-31',NULL,NULL,NULL,1796083200000,1796083200000)").run();
      apply(sql, "0017-billing-anniversary.sql");
      expect(sql.prepare("SELECT period_start,period_end,amount_rs FROM payments WHERE id='p'").get()).toEqual({ period_start: "2026-12-01", period_end: "2027-01-31", amount_rs: 600 });
      expect(() => sql.prepare("INSERT INTO payments(id,account_id,kind,pack_key,plan_at_payment,amount_rs,paid_on,created_at,updated_at,period_start,period_end,method,paid_at) VALUES ('p2','a','renewal',NULL,'monthly',600,'2027-01-01',1,1,'2027-01-01','2027-01-31','cash',1)").run()).toThrow(/payment_period_overlap/);
      expect(sql.prepare("SELECT COUNT(*) AS count FROM payments WHERE account_id='a'").get()).toEqual({ count: 1 });
    } finally { sql.close(); }
  });
});
