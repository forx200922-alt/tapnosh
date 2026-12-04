import { describe, expect, it } from "vitest";
import { EXPIRED_VOUCHER_RETENTION_DAYS, EVENT_RETENTION_MONTHS, PUBLIC_API_RATE_RETENTION_MS } from "../../src/shared/constants";
import { cleanupPublicRetention, monthsAgoUtc } from "../../src/server/public/retention";

type RecordedStatement = { sql: string; values: unknown[] };

function fakeDatabase() {
  const recorded: RecordedStatement[] = [];
  const database = {
    prepare(sql: string) {
      const statement: RecordedStatement = { sql, values: [] };
      return {
        bind(...values: unknown[]) { statement.values = values; return this; },
        async run() { recorded.push(statement); return { success: true }; },
      };
    },
    async batch(statements: Array<{ run(): Promise<unknown> }>) {
      await Promise.all(statements.map((statement) => statement.run()));
      return [];
    },
  } as unknown as D1Database;
  return { database, recorded };
}

describe("public data retention", () => {
  it("subtracts calendar months while clamping to the target month's last day", () => {
    const now = Date.parse("2024-03-31T12:30:45.123Z");
    expect(new Date(monthsAgoUtc(now, 1)).toISOString()).toBe("2024-02-29T12:30:45.123Z");
    expect(new Date(monthsAgoUtc(now, EVENT_RETENTION_MONTHS)).toISOString()).toBe("2023-03-31T12:30:45.123Z");
  });

  it("rejects a negative or fractional calendar-month interval", () => {
    expect(() => monthsAgoUtc(Date.now(), -1)).toThrow(RangeError);
    expect(() => monthsAgoUtc(Date.now(), 1.5)).toThrow(RangeError);
  });

  it("deletes events, expired vouchers and rate buckets at their configured cutoffs", async () => {
    const { database, recorded } = fakeDatabase();
    const now = Date.parse("2026-12-04T00:00:00.000Z");
    await cleanupPublicRetention(database, now);

    expect(recorded).toHaveLength(3);
    expect(recorded.map(({ sql }) => sql)).toEqual([
      "DELETE FROM events WHERE created_at < ?",
      "DELETE FROM vouchers WHERE expires_at < ?",
      "DELETE FROM public_rate_limits WHERE window_start < ?",
    ]);
    expect(recorded.map(({ values }) => values[0])).toEqual([
      Date.parse("2025-12-04T00:00:00.000Z"),
      now - EXPIRED_VOUCHER_RETENTION_DAYS * 24 * 60 * 60 * 1000,
      now - PUBLIC_API_RATE_RETENTION_MS,
    ]);
  });
});
