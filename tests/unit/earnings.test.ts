import { describe, expect, it } from "vitest";
import { EarningsQuery, earningsRange, earningsRoutes } from "../../src/server/admin/earnings";
import { createD1Harness } from "../helpers/d1";

describe("earnings periods", () => {
  it("totals payments within the inclusive range and excludes voids and complimentary payments", async () => {
    const { sql, database } = createD1Harness();
    try {
      const insert = sql.prepare(`INSERT INTO payments (id, kind, plan_at_payment, amount_rs, paid_on, voided_at, created_at, updated_at)
        VALUES (?, ?, 'monthly', ?, ?, ?, 1, 1)`);
      insert.run("first", "first", 600, "2026-12-01", null);
      insert.run("renewal", "renewal", 800, "2026-12-31", null);
      insert.run("void", "renewal", 900, "2026-12-15", null);
      sql.prepare("UPDATE payments SET voided_at = 1, void_reason = 'Test' WHERE id = 'void'").run();
      sql.prepare(`INSERT INTO payments (id, kind, plan_at_payment, amount_rs, paid_on, covers_to, note, created_at, updated_at)
        VALUES ('free', 'complimentary', 'monthly', 0, '2026-12-15', '2026-12-31', 'Test', 1, 1)`).run();
      insert.run("outside", "first", 700, "2027-01-01", null);
      const response = await earningsRoutes.request("/earnings?period=custom&from=2026-12-01&to=2026-12-31", {}, { DB: database } as Env);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ data: { total: 1400 } });
    } finally { sql.close(); }
  });
  it("uses the full current business month and year", () => {
    expect(earningsRange({ period: "month" }, "2028-02-14")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(earningsRange({ period: "year" }, "2028-02-14")).toEqual({ from: "2028-01-01", to: "2028-12-31" });
  });
  it("accepts inclusive custom ranges and rejects invalid dates and reversed ranges", () => {
    const range = { period: "custom", from: "2026-12-01", to: "2026-12-01" } as const;
    expect(EarningsQuery.safeParse(range).success).toBe(true);
    expect(earningsRange(range, "2026-12-23")).toEqual({ from: range.from, to: range.to });
    expect(EarningsQuery.safeParse({ ...range, to: "2026-11-30" }).success).toBe(false);
    expect(EarningsQuery.safeParse({ ...range, to: "2026-02-30" }).success).toBe(false);
    expect(EarningsQuery.safeParse({ period: "month", from: range.from }).success).toBe(false);
  });
});
