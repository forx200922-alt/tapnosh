import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { SUPPORT_SUBMISSION_RATE_WINDOW_MS } from "../../src/shared/constants";
import { allowSupportSubmission } from "../../src/server/public/support";

function d1(database: DatabaseSync): D1Database {
  database.exec("CREATE TABLE public_rate_limits (bucket_key TEXT NOT NULL, window_start INTEGER NOT NULL, request_count INTEGER NOT NULL, PRIMARY KEY (bucket_key, window_start))");
  const binding = {
    prepare(query: string) {
      let values: unknown[] = [];
      const statement = {
        bind(...parameters: unknown[]) { values = parameters; return statement; },
        async first<T>(): Promise<T | null> {
          return database.prepare(query).get(...values as (string | number | null)[]) as T | undefined ?? null;
        },
      };
      return statement;
    },
  };
  return binding as unknown as D1Database;
}

describe("support submission rate limit", () => {
  it("allows five per IP in an hour, blocks the sixth, and opens a new bucket next hour", async () => {
    const sqlite = new DatabaseSync(":memory:");
    const database = d1(sqlite);
    const hour = SUPPORT_SUBMISSION_RATE_WINDOW_MS;
    for (let index = 0; index < 5; index += 1) expect(await allowSupportSubmission(database, "203.0.113.7", hour * 42 + index)).toBe(true);
    expect(await allowSupportSubmission(database, "203.0.113.7", hour * 42 + 5)).toBe(false);
    expect(await allowSupportSubmission(database, "203.0.113.7", hour * 43)).toBe(true);
    const stored = sqlite.prepare("SELECT bucket_key, request_count FROM public_rate_limits ORDER BY window_start").all() as Array<{ bucket_key: string; request_count: number }>;
    expect(stored).toHaveLength(2);
    expect(stored.every((row) => row.bucket_key !== "203.0.113.7")).toBe(true);
    expect(stored.map((row) => row.request_count)).toEqual([6, 1]);
    sqlite.close();
  });
});
