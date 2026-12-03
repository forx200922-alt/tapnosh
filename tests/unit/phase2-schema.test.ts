import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

describe("Phase 2 schema migration", () => {
  it("adds hashed devices and ordered pic menu image pairs", () => {
    const database = new DatabaseSync(":memory:");
    try {
      for (const migration of [
        "0001-better-auth.sql", "0002-phase1-foundation.sql", "0003-payment-audit-fields.sql",
        "0004-complimentary-payments.sql", "0005-payment-ledger.sql", "0006-phase2-public.sql", "0007-cover-position.sql",
      ]) {
        const contents = readFileSync(resolve(process.cwd(), "migrations", migration), "utf8");
        for (const statement of contents.split("--> statement-breakpoint")) if (statement.trim()) database.exec(statement.trim());
      }
      expect(database.prepare("PRAGMA table_info(devices)").all().map((row) => row.name)).toEqual(["id", "token_hash", "first_seen", "last_seen"]);
      expect(database.prepare("PRAGMA table_info(pic_menu_images)").all().map((row) => row.name)).toEqual(["id", "restaurant_id", "key_480", "key_960", "sort", "created_at"]);
      expect(database.prepare("PRAGMA index_list(events)").all().map((row) => row.name)).toContain("events_device_type_created_idx");
    } finally {
      database.close();
    }
  });
});
