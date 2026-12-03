import { describe, expect, it } from "vitest";
import { accountLedgerRecompute } from "../../src/server/admin/accounts/ledger-sql";

describe("D1 ledger recomputation statements", () => {
  it("builds coverage and account-state updates with every binding parameter", () => {
    const prepared: Array<{ sql: string; values: unknown[] }> = [];
    const database = {
      prepare(sql: string) {
        return { bind(...values: unknown[]) { const statement = { sql, values }; prepared.push(statement); return statement; } };
      },
    } as unknown as D1Database;

    const statements = accountLedgerRecompute(database, "account-1", "2026-03-10");

    expect(statements).toHaveLength(2);
    expect(prepared[0]?.sql).toContain("WITH RECURSIVE ordered");
    expect(prepared[0]?.sql).toContain("UPDATE payments");
    expect(prepared[1]?.sql).toContain("UPDATE accounts SET");
    for (const item of prepared) expect(item.sql.match(/\?/gu)?.length).toBe(item.values.length);
    expect(prepared[1]?.values).toContain("2026-03-10");
  });
});
