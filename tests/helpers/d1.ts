import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
export function createD1Harness(options: { beforeMigration?: string } = {}) {
  const sql = new DatabaseSync(":memory:");
  for (const migration of readdirSync(resolve(process.cwd(), "migrations")).filter((name) => name.endsWith(".sql")).sort()) {
    if (migration === options.beforeMigration) break;
    const contents = readFileSync(resolve(process.cwd(), "migrations", migration), "utf8");
    for (const statement of contents.split("--> statement-breakpoint")) if (statement.trim()) sql.exec(statement.trim());
  }
  const database = {
    prepare(query: string) {
      let values: unknown[] = [];
      return {
        bind(...parameters: unknown[]) { values = parameters; return this; },
        async first<T>(columnName?: string): Promise<T | null> {
          const row = sql.prepare(query).get(...values as (null | number | string | Uint8Array)[]) as Record<string, unknown> | undefined;
          if (!row) return null;
          if (columnName !== undefined) return row[columnName] as T ?? null;
          return row as T;
        },
        async all<T>(): Promise<{ results: T[]; success: boolean; meta: Record<string, unknown> }> {
          return { results: sql.prepare(query).all(...values as (null | number | string | Uint8Array)[]) as T[], success: true, meta: { changes: 0 } };
        },
        async run() {
          const result = sql.prepare(query).run(...values as (null | number | string | Uint8Array)[]);
          return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
        },
        async raw<T>(): Promise<T[]> {
          const statement = sql.prepare(query);
          statement.setReturnArrays(true);
          return statement.all(...values as (null | number | string | Uint8Array)[]) as T[];
        },
      };
    },
    async batch(statements: Array<{ run(): Promise<unknown> }>) {
      sql.exec("BEGIN");
      try { const results = await Promise.all(statements.map((statement) => statement.run())); sql.exec("COMMIT"); return results; }
      catch (error) { sql.exec("ROLLBACK"); throw error; }
    },
  } as unknown as D1Database;
  return { sql, database };
}
